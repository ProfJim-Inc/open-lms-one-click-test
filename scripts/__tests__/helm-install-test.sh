#!/usr/bin/env bash
# API_IMAGE and WEB_IMAGE must include a tag. Everything lives in a fresh kind cluster.
set +x
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${API_IMAGE:?set API_IMAGE to repository:tag}" "${WEB_IMAGE:?set WEB_IMAGE to repository:tag}"
[[ ${API_IMAGE##*/} == *:* && ${WEB_IMAGE##*/} == *:* ]] || exit 2

umask 077
work=$(mktemp -d)
export KUBECONFIG="$work/kubeconfig"
cluster="helm-$(basename "$work" | tr '[:upper:].' '[:lower:]-')"
chart=deploy/helm/open-lms
k() { kubectl -n lms "$@"; }
fail() { echo "FAIL: $*" >&2; exit 1; }

# Keep generated secrets out of both command lines and diagnostics.
redact() {
  local line secret
  while IFS= read -r line; do
    for secret in "${db_password:-}" "${admin_password:-}" "${password:-}" "${access:-}"; do
      if [[ -n $secret ]]; then line=${line//"$secret"/[redacted]}; fi
    done
    printf '%s\n' "$line"
  done
}

cleanup() {
  local status=$?
  set +e
  if [[ -n ${watcher:-} ]]; then kill "$watcher" 2>/dev/null; fi
  if (( status != 0 )); then
    {
      k get pods -o wide
      for selector in fixture app.kubernetes.io/instance=open-lms; do
        k logs -l "$selector" --prefix --all-containers --tail=60 --max-log-requests=10
      done
    } 2>&1 | redact >&2
  fi
  kind delete cluster --name "$cluster" || status=1
  rm -rf "$work"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

kind create cluster --name "$cluster" --wait 2m
kubectl create namespace lms
db_password=$(openssl rand -hex 16)
admin_password=$(openssl rand -hex 16)
password=$(openssl rand -hex 16)
email=helm-admin@example.test
printf 'POSTGRES_PASSWORD=%s\nKC_BOOTSTRAP_ADMIN_PASSWORD=%s\n' "$db_password" "$admin_password" > "$work/fixtures.env"
k create secret generic fixtures --from-env-file="$work/fixtures.env"

# Import a private copy of the real realm with a verified user and a separate
# password-grant client, leaving the application's lms-web client PKCE-only.
printf '%s' "$password" | jq -Rs --arg email "$email" --slurpfile realm deploy/keycloak/lms-realm.json '
  . as $password | $realm[0] |
  .users = [{username: $email, email: $email, emailVerified: true, enabled: true,
    firstName: "Helm", lastName: "Admin", realmRoles: ["lms-admin"],
    credentials: [{type: "password", value: $password, temporary: false}]}] |
  .clients += [{clientId: "install-smoke", protocol: "openid-connect", publicClient: true,
    standardFlowEnabled: false, directAccessGrantsEnabled: true,
    defaultClientScopes: ["basic", "profile", "email", "roles"],
    protocolMappers: [{name: "LMS audience", protocol: "openid-connect",
      protocolMapper: "oidc-audience-mapper",
      config: {"included.client.audience": "lms-web", "access.token.claim": "true"}}]}]
' > "$work/lms-realm.json"
k create secret generic realm --from-file="$work/lms-realm.json"
k apply -f deploy/helm/install-test.yaml

# Pull fixtures while Docker builds. No registry credentials or pushes.
docker build -f deploy/docker/api.Dockerfile -t "$API_IMAGE" .
docker build -f deploy/docker/next.Dockerfile --build-arg APP=web -t "$WEB_IMAGE" .
kind load docker-image "$API_IMAGE" "$WEB_IMAGE" --name "$cluster"
k wait --for=condition=Ready pods -l fixture --timeout=3m

curl_in_cluster() { k exec -i allowed -- curl -q -sS --max-time 15 "$@"; }
curl_in_cluster -f -X PUT http://storage:8333/lms -o /dev/null

# deploy/helm/README.md, using the private test services without TLS.
cat > "$work/api.env" <<ENV
DATABASE_URL=postgresql://lms:$db_password@postgres:5432/lms
REDIS_URL=redis://valkey:6379
BOOTSTRAP_ADMIN_EMAIL=$email
ENV
k create secret generic open-lms-secrets --from-env-file="$work/api.env"
values="$work/lms-values.yaml"
jq -n --arg api "$API_IMAGE" --arg web "$WEB_IMAGE" '
  def app: {image: (capture("^(?<repository>.+):(?<tag>[^:]+)$"))};
  {api: ($api | app), web: ($web | app), existingSecret: "open-lms-secrets",
   config: {S3_ENDPOINT: "http://storage:8333", S3_BUCKET: "lms",
     OIDC_ISSUER: "http://localhost:8080/realms/lms", OIDC_AUDIENCE: "lms-web",
     OIDC_JWKS_URL: "http://keycloak:8080/realms/lms/protocol/openid-connect/certs"},
   networkPolicy: {enabled: true, ingressFrom: [{podSelector: {matchLabels: {fixture: "allowed"}}}]}}
' > "$values"

inventory() {
  k get deploy,rs,pod,job,svc,cm,secret,sa,pdb,hpa,ingress,networkpolicy,pvc -o name | sort
}
inventory > "$work/before"

# Inspect admitted pod specs, including the short-lived migration hook.
secure='
  .spec.automountServiceAccountToken == false and
  (.spec.securityContext | contains({runAsNonRoot:true, runAsUser:1000, runAsGroup:1000,
    fsGroup:1000, seccompProfile:{type:"RuntimeDefault"}})) and
  all(.spec.containers[]; .securityContext | contains({allowPrivilegeEscalation:false,
    readOnlyRootFilesystem:true, capabilities:{drop:["ALL"]}}))'

with_migration() {
  # Helm waits for this Job, then hook-succeeded deletes it before Helm returns.
  kubectl -n lms get pods -l job-name=open-lms-migrate --watch --output-watch-events -o json > "$work/events" &
  watcher=$!
  "$@"
  # Allow the watch stream to catch up with Helm, even on a busy runner.
  for _ in {1..20}; do
    if jq -se "any(.[].object; .status.phase == \"Succeeded\" and
      .status.containerStatuses[0].restartCount == 0 and ($secure))" "$work/events" >/dev/null 2>&1; then
      kill "$watcher" 2>/dev/null || true
      wait "$watcher" || true
      watcher=
      return
    fi
    sleep 0.25
  done
  fail "missing successful, secure migration pod on $2"
}

api=http://open-lms-api:4000
web=http://open-lms-web:3000
# A pod is Ready a moment before the node routes its Service. Until then connections are refused.
# Retry only that. The checks below still see any other failure on their first request.
wait_for_service() {
  local status
  for _ in {1..30}; do
    status=0
    curl_in_cluster "$1/health" -o /dev/null || status=$?
    [[ $status == 7 ]] || return 0
    sleep 1
  done
  fail "$1 still refuses connections"
}

check_pods() {
  local level=$1 pod
  for app in api web; do k rollout status "deployment/open-lms-$app" --timeout=2m; done
  k get pods -o json > "$work/pods"
  jq -e '
    all(.items[]; .status.phase == "Running" and
      any(.status.conditions[]; .type == "Ready" and .status == "True") and
      all(.status.containerStatuses[]; .ready and .restartCount == 0)) and
    ([.items[] | select(.metadata.labels["app.kubernetes.io/component"])] |
      (map(.metadata.labels["app.kubernetes.io/component"]) | sort) == ["api","api","web","web"] and
      all(.[]; '"$secure"'))' "$work/pods" >/dev/null || fail "pod readiness, restarts or security context"
  jq -r '.items[] | select(.metadata.labels["app.kubernetes.io/component"] == "api") |
    .metadata.name' "$work/pods" > "$work/api-pods"
  while read -r pod; do
    [[ $(k exec "$pod" -- printenv LOG_LEVEL) == "$level" ]] || fail "$pod did not roll out LOG_LEVEL=$level"
  done < "$work/api-pods"
  wait_for_service "$api"
  wait_for_service "$web"
}

expect_http() {
  local expected=$1 url=$2 result
  result=$(curl_in_cluster -w '\n%{http_code}' "$url" "${@:3}")
  [[ ${result##*$'\n'} == "$expected" ]] || fail "$url expected $expected, got ${result##*$'\n'}"
  if [[ $url == "$api/ready" ]]; then
    jq -e '.ready == true and .checks.database == true and .checks.storage == true' \
      <<< "${result%$'\n'*}" >/dev/null || fail "database or storage not ready"
  fi
}
sql() { k exec postgres -- psql -U lms -d lms -v ON_ERROR_STOP=1 -qAtc "$1"; }

echo '== Install and sign in'
with_migration helm install open-lms "$chart" -n lms -f "$values" --atomic --wait --timeout 10m
check_pods info
expect_http 200 "$api/health"
expect_http 200 "$api/ready"
expect_http 200 "$web/health"
expect_http 200 "$web/"
expect_http 401 "$api/me"
access=$(printf '%s' "$password" | curl_in_cluster -f \
  http://keycloak:8080/realms/lms/protocol/openid-connect/token \
  -d grant_type=password -d client_id=install-smoke -d "username=$email" \
  --data-urlencode password@- -d 'scope=openid email profile' |
  jq -er '.access_token | strings | select(length > 0)')
printf 'Authorization: Bearer %s\n' "$access" | expect_http 200 "$api/me" -H @-
# The config change below restarts both API replicas after removing the bootstrap setting.
k patch secret open-lms-secrets --type=json -p='[{"op":"remove","path":"/data/BOOTSTRAP_ADMIN_EMAIL"}]' >/dev/null
sed -i '/^BOOTSTRAP_ADMIN_EMAIL=/d' "$work/api.env"

echo '== NetworkPolicy'
ip=$(k get svc open-lms-api -o jsonpath='{.spec.clusterIP}')
expect_http 200 "http://$ip:4000/health"
# Require a connection timeout on the same numeric target. DNS/exec errors must fail.
status=0
code=$(k exec denied -- curl -q -s --connect-timeout 3 --max-time 5 -o /dev/null \
  -w '%{http_code} %{num_connects}' "http://$ip:4000/health") || status=$?
[[ $status == 28 && $code == '000 0' ]] || fail "expected NetworkPolicy to drop the denied connection"

echo '== Upgrade and roll back'
row=$(sql "INSERT INTO organisations (name) VALUES ('Helm test') RETURNING id")
[[ -n $row ]] || fail "no row inserted"
for level in debug info; do
  if [[ $level == debug ]]; then
    with_migration helm upgrade open-lms "$chart" -n lms -f "$values" --atomic --wait --timeout 10m \
      --set-string config.LOG_LEVEL=debug
  else
    helm rollback open-lms 1 -n lms --wait --timeout 4m
  fi
  # Old pods may still be terminating when the Deployment becomes available.
  while read -r pod; do k wait --for=delete "pod/$pod" --timeout=90s; done < "$work/api-pods"
  check_pods "$level"
  [[ $(sql "SELECT id FROM organisations WHERE name='Helm test'") == "$row" ]] || fail "lost pre-upgrade row"
  expect_http 200 "$api/ready"
  expect_http 200 "$web/health"
done

echo '== Uninstall'
helm uninstall open-lms -n lms --wait --cascade foreground --timeout 2m
inventory > "$work/after"
diff -u "$work/before" "$work/after" || fail "unexpected resources after uninstall"
