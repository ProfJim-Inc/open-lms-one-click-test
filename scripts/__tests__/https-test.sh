#!/usr/bin/env bash
# "HTTPS on one server" on a disposable Compose install: certificates from a certificate authority
# that checks the names as Let's Encrypt does, a whole sign-in over HTTPS, what stays private,
# then the same with a certificate of our own. Needs ports 80 and 443, and the three names below
# in /etc/hosts as 127.0.0.1.
set +x
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 022

fail() { echo "FAIL: $*" >&2; exit 1; }
web=learn.example.test auth=auth.example.test content=content.example.net
for name in "$web" "$auth" "$content"; do
  [[ $(getent ahostsv4 "$name" | awk 'NR == 1 { print $1 }') == 127.0.0.1 ]] ||
    fail "$name must be 127.0.0.1 in /etc/hosts"
done

work=$(mktemp -d)
chmod 755 "$work"
export HTTPS_TEST_DIR="$work"
POSTGRES_PASSWORD=$(openssl rand -hex 16)
KEYCLOAK_ADMIN_PASSWORD=$(openssl rand -hex 16)
LTI_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32)
export BOOTSTRAP_ADMIN_EMAIL=https-admin@example.test
# Everything goes through .env, as it does on a real server.
# The first sign-in only sets up the authenticator, so with REQUIRE_ADMIN_MFA on the LMS asks for a
# second one. The smoke test turns it off for the same script; real installs keep it on.
settings() {
  cat >"$work/.env" <<ENV
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
KEYCLOAK_ADMIN_PASSWORD=$KEYCLOAK_ADMIN_PASSWORD
KEYCLOAK_DB=postgres
BOOTSTRAP_ADMIN_EMAIL=$BOOTSTRAP_ADMIN_EMAIL
COMPOSE_PROFILES=https
LMS_WEB_URL=https://$web
KC_HOSTNAME=https://$auth
KC_PROXY_HEADERS=xforwarded
SCORM_CONTENT_ORIGIN=https://$content
REQUIRE_ADMIN_MFA=false
LMS_PUBLIC_URL=https://$web
LTI_KEY_ENCRYPTION_KEY=$LTI_KEY_ENCRYPTION_KEY
LMS_WEB_PORT=127.0.0.1:3000
LMS_API_PORT=127.0.0.1:4000
ENV
  printf '%s\n' "$@" >>"$work/.env"
}
compose=(docker compose -p open-lms-https -f deploy/compose/docker-compose.yml
  -f deploy/compose/https-test.yml --env-file "$work/.env")

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    "${compose[@]}" ps -a || true
    "${compose[@]}" logs --no-color --tail 60 proxy pebble web api keycloak || true
  fi
  "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1 || status=1
  rm -rf -- "$work"
  exit "$status"
}
trap cleanup EXIT

# Pebble checks a name on port 80 and 443 here, as the real one does.
pebble=$(docker create ghcr.io/letsencrypt/pebble:2.10.3)
docker cp "$pebble:/test/certs/pebble.minica.pem" "$work/pebble-ca.pem"
docker cp "$pebble:/test/config/pebble-config.json" - | tar -xO |
  jq '.pebble.httpPort = 80 | .pebble.tlsPort = 443 |
    .pebble.certificate = "/test/certs/localhost/cert.pem" |
    .pebble.privateKey = "/test/certs/localhost/key.pem"' >"$work/pebble-config.json"
docker rm "$pebble" >/dev/null
chmod 644 "$work"/pebble*

settings 'CADDY_GLOBAL_OPTIONS="acme_ca https://pebble:14000/dir
acme_ca_root /pebble-ca.pem"'
"${compose[@]}" up -d --build --wait --wait-timeout 600

curl -fsSk https://localhost:15000/roots/0 >"$work/root.pem"
get() { curl -q -sS --max-time 20 --cacert "$work/root.pem" "$@"; }
code() { get -o /dev/null -w '%{http_code}' "$@"; }
expect() {
  local want=$1 got
  shift
  got=$(code "$@") || fail "$* did not answer"
  [ "$got" = "$want" ] || fail "$* returned $got, expected $want"
}
serial() { openssl s_client -connect "$1:443" -servername "$1" </dev/null 2>/dev/null | openssl x509 -noout -serial; }

echo "== Every name gets a certificate"
for name in "$web" "$auth" "$content"; do
  get -o /dev/null --retry 30 --retry-delay 2 --retry-all-errors "https://$name/" ||
    fail "no trusted certificate for $name"
done

checks() {
  echo "== HTTP moves to HTTPS, and browsers are told to stay"
  [ "$(get -o /dev/null -w '%{http_code} %{redirect_url}' "http://$web/courses")" = "308 https://$web/courses" ] ||
    fail "http is not redirected"
  # Saved first: grep -q stops reading at its match, and under pipefail curl would then fail the check.
  get -o /dev/null -D "$work/headers" "https://$web/" || fail "$web did not answer"
  grep -qi '^strict-transport-security: max-age=31536000' "$work/headers" || fail "no HSTS header"

  echo "== Keycloak names itself by its public address"
  get "https://$auth/realms/lms/.well-known/openid-configuration" |
    jq -e --arg issuer "https://$auth/realms/lms" '.issuer == $issuer' >/dev/null || fail "wrong issuer"

  echo "== The API answers other systems and nothing more"
  expect 401 "https://$web/scim/v2/Users"
  # No signing key is set here, so the API's own "not found" is the right answer.
  get "https://$web/.well-known/jwks.json" | jq -e '.error.code == "not_found"' >/dev/null ||
    fail "the launch keys are not reachable"
  # MCP is off here, so the API's own "not found" shows that these two reach it.
  for url in "$web/mcp/register" "$auth/.well-known/oauth-authorization-server/realms/lms"; do
    get "https://$url" | jq -e '.error.code == "not_found"' >/dev/null || fail "$url does not reach the API"
  done
  get "https://$web/lti/jwks" | jq -e '.keys | type == "array"' >/dev/null ||
    fail "a learning tool cannot fetch the LMS's keys"
  for path in /ready /me /admin/scim/tokens /scim/v2/../../me /lti/..%2fme; do
    if get --path-as-is "https://$web$path" | jq -e 'has("ready") or has("error")' >/dev/null 2>&1; then
      fail "the API answered $path"
    fi
  done
  expect 404 "https://$content/me"
}
checks

echo "== The Keycloak admin side is closed, however the path is written"
for path in /admin /admin/ /admin/master/console/ /admin/realms/lms/users /realms/master \
  /realms/master/protocol/openid-connect/token /realms/lms/../master /realms/lms/%2e%2e/master \
  /realms/lms%2f..%2fmaster //realms/master /realms/lms/..\;/master /admin\;x/realms /metrics /health; do
  expect 404 --path-as-is "https://$auth$path"
done

echo "== The plain HTTP ports stay on this machine"
for service in web:3000 api:4000 keycloak:8080; do
  [ "$("${compose[@]}" port "${service%:*}" "${service#*:}")" = "127.0.0.1:${service#*:}" ] || fail "$service is open"
done

echo "== Sign in, stay signed in and sign out over HTTPS"
export ADMIN_PASSWORD
ADMIN_PASSWORD=$(openssl rand -hex 16)
kcadm() {
  "${compose[@]}" exec -T -e KC_CLI_PASSWORD="$KEYCLOAK_ADMIN_PASSWORD" keycloak /opt/keycloak/bin/kcadm.sh "$@" \
    --no-config --server http://localhost:8080 --realm master --user admin -r lms </dev/null
}
kcadm create users -s "username=$BOOTSTRAP_ADMIN_EMAIL" -s "email=$BOOTSTRAP_ADMIN_EMAIL" \
  -s emailVerified=true -s enabled=true -s firstName=Https -s lastName=Admin >/dev/null
kcadm set-password --username "$BOOTSTRAP_ADMIN_EMAIL" --new-password "$ADMIN_PASSWORD" >/dev/null
kcadm add-roles --uusername "$BOOTSTRAP_ADMIN_EMAIL" --rolename lms-admin >/dev/null
SSL_CERT_FILE="$work/root.pem" TEST_WEB_URL="https://$web" TEST_AUTH_URL="https://$auth" \
  python3 scripts/__tests__/web-sign-in-test.py || fail "sign-in over HTTPS"

echo "== A new proxy container keeps its certificates"
before=$(serial "$web")
[ -n "$before" ] || fail "no certificate to compare"
"${compose[@]}" up -d --no-deps --force-recreate --wait proxy
expect 200 --retry 10 --retry-connrefused "https://$web/health"
[ "$(serial "$web")" = "$before" ] || fail "the proxy asked for a new certificate"

echo "== Your own certificate, and the admin console for chosen addresses"
mkdir "$work/certs"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=$web" \
  -addext "subjectAltName=DNS:$web,DNS:$auth,DNS:$content" \
  -keyout "$work/certs/privkey.pem" -out "$work/certs/fullchain.pem" 2>/dev/null
chmod 644 "$work/certs/privkey.pem"
"${compose[@]}" stop pebble
settings "TLS_CERT_DIR=$work/certs" 'KEYCLOAK_ADMIN_FROM=10.0.0.0/8 172.16.0.0/12 192.168.0.0/16'
"${compose[@]}" up -d --no-deps --wait proxy
cp "$work/certs/fullchain.pem" "$work/root.pem"
checks
expect 200 "https://$auth/realms/master/.well-known/openid-configuration"
expect 200 "https://$auth/admin/master/console/"
echo "HTTPS test passed."
