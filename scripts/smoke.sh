#!/usr/bin/env bash
# Clean-install smoke test for the development Compose setup.
# Starts every service from nothing, then checks: the database (migrations applied, API ready),
# the file store, the sample data commands, sign-in (OIDC discovery, realm binding and group
# claims), the web app and first-admin sign-in. Tears it all down after.
set +x
set -euo pipefail
cd "$(dirname "$0")/.."

# A fresh install must be usable within this many seconds (task: install in under 15 minutes).
# The clock starts before anything is pulled or built, so the number is a cold-start worst case.
budget=${INSTALL_BUDGET_SECONDS:-900}
case "$budget" in '' | *[!0-9]*) echo "INSTALL_BUDGET_SECONDS must be a whole number of seconds" >&2; exit 2 ;; esac
started=$(date +%s)

# The API provisions this address as IT admin at startup. Never use an operator's .env.
export BOOTSTRAP_ADMIN_EMAIL=smoke-admin@example.test
unset KEYCLOAK_IMAGE KEYCLOAK_DB_PASSWORD KC_HOSTNAME KC_PROXY_HEADERS LMS_WEB_URL
export KEYCLOAK_DB=postgres
export POSTGRES_PASSWORD KEYCLOAK_ADMIN_PASSWORD
POSTGRES_PASSWORD=$(openssl rand -hex 16)
KEYCLOAK_ADMIN_PASSWORD=$(openssl rand -hex 16)
compose=(docker compose -f deploy/compose/docker-compose.yml -f deploy/compose/smoke.yml
  --env-file /dev/null -p open-lms-smoke)

fail() { echo "FAIL: $*" >&2; exit 1; }
down() { "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1; }

cleanup() {
  status=$?
  # On failure, show service state and recent logs. The passwords are random and die with the run.
  if [ "$status" -ne 0 ]; then
    "${compose[@]}" ps -a || true
    "${compose[@]}" logs --no-color --tail 80 postgres keycloak-db api web keycloak || true
  fi
  if ! down; then
    echo "FAIL: could not remove smoke containers and volumes" >&2
    [ "$status" -ne 0 ] || status=1
  fi
  unset POSTGRES_PASSWORD KEYCLOAK_ADMIN_PASSWORD password admin_token access
  if [ "$status" -eq 0 ]; then echo "Smoke test passed."; fi
  exit "$status"
}
trap cleanup EXIT

down || fail "could not remove previous smoke install"
"${compose[@]}" up -d --build --wait --wait-timeout 600

# All HTTP checks, including credential exchanges, stay on this machine.
export no_proxy=localhost

echo "== API and web liveness"
for url in http://localhost:4000/health http://localhost:3000/health; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "$url") || fail "could not reach $url"
  [ "$code" = "200" ] || fail "$url returned $code, expected 200"
done

echo "== API ready (database + file store)"
ready=$(curl -fsS http://localhost:4000/ready) || fail "API /ready did not return 200"
echo "$ready"
echo "$ready" | grep -q '"database":true' || fail "database check"
echo "$ready" | grep -q '"storage":true' || fail "file store check"

echo "== Migrations applied"
tables=$("${compose[@]}" exec -T postgres psql -U lms -d lms -tAc \
  "select count(*) from information_schema.tables where table_schema='public' and table_name in ('organisations','users','courses','enrolments')")
[ "$tables" = "4" ] || fail "expected 4 tables, found $tables"

echo "== Sample data: refused without the setting, loads, loads again unchanged, is removed"
sample=node_modules/@open-lms/db/dist/sample-data/main.js
once=("${compose[@]}" run --rm -T)
sample_people() {
  "${compose[@]}" exec -T postgres psql -U lms -d lms -tAc \
    "select count(*) from users where organisation_id = '5eed5eed-0000-4000-8000-000000000000'"
}
if refused=$("${once[@]}" api node "$sample" load); then
  fail "sample data loaded without ALLOW_SAMPLE_DATA"
fi
echo "$refused" | grep -q "ALLOW_SAMPLE_DATA=true" || fail "the load failed for another reason"
[ "$(sample_people)" = "0" ] || fail "sample data was written without ALLOW_SAMPLE_DATA"
"${once[@]}" -e ALLOW_SAMPLE_DATA=true api node "$sample" load || fail "sample data did not load"
[ "$(sample_people)" = "50" ] || fail "expected 50 sample people"
again=$("${once[@]}" -e ALLOW_SAMPLE_DATA=true api node "$sample" load) || fail "second load failed"
echo "$again" | grep -q "already there" || fail "second load should change nothing"
"${once[@]}" api node "$sample" remove || fail "sample data was not removed"
[ "$(sample_people)" = "0" ] || fail "sample people left after remove"

echo "== Sign-in (Keycloak OIDC discovery)"
# Saved first: grep -q stops reading at its match, and under pipefail curl would then fail the check.
discovery=$(curl -fsS http://localhost:8080/realms/master/.well-known/openid-configuration) \
  || fail "Keycloak OIDC discovery"
grep -q '"issuer"' <<< "$discovery" || fail "Keycloak OIDC discovery"

echo "== Web app"
curl -fsS -o /dev/null http://localhost:3000/ || fail "web /"
curl -fsS -o /dev/null http://localhost:3000/admin/setup || fail "web /admin/setup"

echo "== Create the first admin"
keycloak=http://localhost:8080
# Pass passwords and bearer headers through pipes, keeping them out of process arguments.
token() {
  printf '%s' "$4" | curl -q -fsS "$keycloak/realms/$1/protocol/openid-connect/token" \
    -d grant_type=password -d "client_id=$2" -d "username=$3" --data-urlencode password@- \
    -d 'scope=openid email profile' | jq -er '.access_token | strings | select(length > 0)'
}
admin_token=$(token master admin-cli admin "$KEYCLOAK_ADMIN_PASSWORD") || fail "Keycloak bootstrap sign-in"
admin() {
  curl -q -fsS -H @<(printf 'Authorization: Bearer %s\n' "$admin_token") \
    -H 'Content-Type: application/json' "$keycloak/admin/realms/lms${1:+/$1}" "${@:2}"
}

echo "== Two-step sign-in flow imported"
admin '' | jq -e '.browserFlow == "LMS browser"' >/dev/null || fail "lms realm must use LMS browser"
admin authentication/flows | jq -e 'any(.[]; .alias == "LMS browser")' >/dev/null \
  || fail "LMS browser flow missing from lms realm"

# The API links the new Keycloak subject only on a verified email match.
password=$(openssl rand -hex 16)
created=$(printf '%s' "$password" | jq -Rs --arg email "$BOOTSTRAP_ADMIN_EMAIL" '{
  username: $email, email: $email, emailVerified: true, enabled: true,
  firstName: "Smoke", lastName: "Admin",
  credentials: [{type: "password", value: ., temporary: false}]
}' | admin users -d @- -o /dev/null -w '%{http_code} %header{location}') || fail "create first admin"
[[ "$created" == "201 "*/users/?* ]] || fail "expected a new Keycloak user location"
user_id=${created##*/}
role=$(admin roles/lms-admin | jq -ce 'select(.id and .name == "lms-admin") | [.]') \
  || fail "find lms-admin role"
code=$(admin "users/$user_id/role-mappings/realm" -d "$role" -o /dev/null -w '%{http_code}') \
  || fail "assign lms-admin role"
[ "$code" = 204 ] || fail "role assignment returned $code, expected 204"

# Keep lms-web PKCE-only. The API still checks for lms-web in the smoke token's audience.
code=$(admin clients -o /dev/null -w '%{http_code}' -d '{
  "clientId":"install-smoke", "protocol":"openid-connect", "publicClient":true,
  "standardFlowEnabled":false, "directAccessGrantsEnabled":true,
  "protocolMappers":[{
    "name":"LMS audience", "protocol":"openid-connect", "protocolMapper":"oidc-audience-mapper",
    "config":{"included.client.audience":"lms-web", "access.token.claim":"true"}
  }]
}') || fail "create smoke client"
[ "$code" = 201 ] || fail "client creation returned $code, expected 201"

echo "== Group paths in lms-web access tokens"
# Keycloak can show the token it would issue, so lms-web stays PKCE-only.
region=$(admin groups -d '{"name":"Region"}' -o /dev/null -w '%header{location}') || fail "create a group"
admin "groups/${region##*/}/children" -d '{"name":"Trainers"}' -o /dev/null || fail "create a nested group"
group=$(admin group-by-path/Region/Trainers | jq -er .id) || fail "find the nested group"
admin "users/$user_id/groups/$group" -X PUT || fail "add the first admin to the nested group"
lookalike=$(admin groups -d '{"name":"Region/Trainers"}' -o /dev/null -w '%header{location}') || fail "create a group with a slash in its name"
admin "users/$user_id/groups/${lookalike##*/}" -X PUT || fail "add the first admin to the group with a slash"
web=$(admin 'clients?clientId=lms-web' | jq -er '.[0].id') || fail "find lms-web"
admin "clients/$web/evaluate-scopes/generate-example-access-token?userId=$user_id" \
  | jq -e '.groups | sort == ["/Region/Trainers", "/Region~/Trainers"]' >/dev/null ||
  fail "expected a full, distinct path for each group in the token"

echo "== Sign in as the first admin"
access=$(token lms install-smoke "$BOOTSTRAP_ADMIN_EMAIL" "$password") || fail "LMS admin sign-in"
# Listing SCIM token metadata requires platform.manage, granted only to IT admins.
code=$(curl -q -sS -H @- -o /dev/null -w '%{http_code}' http://localhost:4000/admin/scim/tokens \
  <<<"Authorization: Bearer $access") || fail "could not reach the admin API"
[ "$code" = 200 ] || fail "admin API returned $code, expected 200"

echo "== Sign in, stay signed in and sign out through the web app"
ADMIN_PASSWORD=$password python3 scripts/__tests__/web-sign-in-test.py || fail "web sign-in"

elapsed=$(($(date +%s) - started))
printf 'Fresh install ready in %dm %02ds (budget %ds)\n' $((elapsed / 60)) $((elapsed % 60)) "$budget"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  printf '### Fresh install time\n\n%dm %02ds from nothing to every check passing (budget %ds).\n' \
    $((elapsed / 60)) $((elapsed % 60)) "$budget" >>"$GITHUB_STEP_SUMMARY"
fi
[ "$elapsed" -le "$budget" ] || fail "fresh install took ${elapsed}s, over the ${budget}s budget"
