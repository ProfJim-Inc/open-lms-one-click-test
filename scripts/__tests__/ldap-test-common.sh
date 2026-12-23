#!/usr/bin/env bash
# Shared by the two disposable LDAP Compose tests. Run from the repo root.
set +x
set -euo pipefail

unset KEYCLOAK_IMAGE KEYCLOAK_DB_PASSWORD KC_HOSTNAME KC_PROXY_HEADERS LMS_WEB_URL
export KEYCLOAK_DB=postgres
export POSTGRES_PASSWORD KEYCLOAK_ADMIN_PASSWORD LDAP_BIND_CREDENTIAL LDAP_TEST_PASSWORD
POSTGRES_PASSWORD=$(openssl rand -hex 16)
KEYCLOAK_ADMIN_PASSWORD=$(openssl rand -hex 16)
LDAP_BIND_CREDENTIAL=$(openssl rand -hex 16)
LDAP_TEST_PASSWORD=$(openssl rand -hex 16)
export LDAP_TRUST_EMAIL=true

project="open-lms-ldap-test-$(openssl rand -hex 6)"
compose=(docker compose -p "$project" --env-file /dev/null -f deploy/compose/docker-compose.yml)

grant() {
  printf %s "$4" | curl -sS "$KEYCLOAK_URL/realms/$1/protocol/openid-connect/token" \
    -d grant_type=password -d "client_id=$2" -d "username=$3" --data-urlencode password@- \
    -d 'scope=openid email profile' "${@:5}"
}

token() {
  grant "$@" -f | jq -er '.access_token | select(length > 0)'
}

assert_denied() {
  grant lms ldap-test "$1" "$2" -w '\n%{http_code}' |
    jq -se 'length == 2 and .[1] == 400 and .[0].error == "invalid_grant"
      and .[0].error_description == "Invalid user credentials"
      and (.[0] | has("access_token") | not)' >/dev/null
}

login_admin() {
  export KEYCLOAK_URL KEYCLOAK_ADMIN_TOKEN
  KEYCLOAK_URL="http://$("${compose[@]}" port keycloak 8080)"
  KEYCLOAK_ADMIN_TOKEN=$(token master admin-cli admin "$KEYCLOAK_ADMIN_PASSWORD")
}

admin() {
  curl -q -fsS -H @- "$KEYCLOAK_URL/admin/realms/lms/$1" "${@:2}" \
    <<<"Authorization: Bearer $KEYCLOAK_ADMIN_TOKEN"
}

alice_id() {
  admin 'users?username=alice&exact=true' | jq -er --arg provider "$1" '
    select(length == 1) | .[] | select(.username == "alice" and .federationLink == $provider
      and .firstName == "Alice" and .lastName == "Learner" and .email == "alice@example.test") | .id'
}

check_membership() {
  admin "users/$1/groups" | jq -e 'any(.[]; .path == "/learners")' >/dev/null
}

create_test_client() {
  admin 'clients?clientId=lms-web' | jq -e 'length == 1 and .[0].directAccessGrantsEnabled == false' >/dev/null
  admin clients -H 'Content-Type: application/json' -d '{
    "clientId":"ldap-test", "protocol":"openid-connect", "publicClient":true,
    "standardFlowEnabled":false, "directAccessGrantsEnabled":true, "fullScopeAllowed":false
  }'
}

check_sign_in() {
  local access
  access=$(token lms ldap-test alice "$LDAP_TEST_PASSWORD")
  curl -q -fsS -H @- "$KEYCLOAK_URL/realms/lms/protocol/openid-connect/userinfo" \
    <<<"Authorization: Bearer $access" |
    jq -e --arg alice "$1" '.sub == $alice and .email == "alice@example.test" and .email_verified == true' >/dev/null
}
