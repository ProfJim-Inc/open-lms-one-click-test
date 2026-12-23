#!/usr/bin/env bash
# The invite client on a real Keycloak: made at start-up, able to do what an invite needs and
# nothing more, given a new secret at the next start, and never made out of a client that belongs
# to people or to another system.
# Needs Docker, curl and jq, and port 8080.
set +x
set -euo pipefail
cd "$(dirname "$0")/../.."

fail() { echo "FAIL: $*" >&2; exit 1; }
base=http://localhost:8080
export POSTGRES_PASSWORD DATABASE_URL KC_BOOTSTRAP_ADMIN_PASSWORD SIGN_IN_ACCOUNTS_CLIENT_SECRET
POSTGRES_PASSWORD=$(openssl rand -hex 24)
DATABASE_URL="postgres://lms:$POSTGRES_PASSWORD@127.0.0.1:5432/lms"
KC_BOOTSTRAP_ADMIN_PASSWORD=$(openssl rand -hex 24)
trap 'docker rm -fv invite-auth invite-db >/dev/null 2>&1 || true' EXIT

docker build -f deploy/docker/keycloak.Dockerfile -t invite-auth .
docker run -d --name invite-db -p 127.0.0.1:5432:5432 \
  -e POSTGRES_USER=lms -e POSTGRES_PASSWORD postgres:17 >/dev/null
for _ in {1..30}; do
  docker exec invite-db pg_isready -q -h 127.0.0.1 -U lms -d lms && break
  sleep 1
done
docker exec invite-db psql -q -U lms -d lms -c 'CREATE SCHEMA keycloak'

# start CLIENT_ID EXPECTED_LINE: a new container on the same database, until it logs that line.
start() {
  docker rm -f invite-auth >/dev/null 2>&1 || true
  docker run -d --network host --name invite-auth -e DATABASE_URL -e KC_DB_SCHEMA=keycloak \
    -e KC_HOSTNAME=$base -e KC_BOOTSTRAP_ADMIN_USERNAME=admin -e KC_BOOTSTRAP_ADMIN_PASSWORD \
    -e SIGN_IN_ACCOUNTS_CLIENT_ID="$1" -e SIGN_IN_ACCOUNTS_CLIENT_SECRET invite-auth >/dev/null
  local logs
  for _ in {1..120}; do
    logs=$(docker logs invite-auth 2>&1)
    [[ "$logs" != *"$SIGN_IN_ACCOUNTS_CLIENT_SECRET"* ]] || fail 'the secret is in the log'
    if [[ "$logs" == *"$2"* ]]; then return; fi
    if [[ "$logs" == *'LMS invite client'* ]]; then break; fi
    sleep 2
  done
  grep 'LMS invite client' <<<"$logs" >&2 || true
  fail "Keycloak did not log: $2"
}

# Secrets and tokens go to curl on standard input, not on its command line.
token_with() {
  curl -sS -K - "$base/realms/lms/protocol/openid-connect/token" <<<"data = \"$1\""
}
client_token() {
  token_with "grant_type=client_credentials&client_id=lms-accounts&client_secret=$1"
}
# call STATUS METHOD PATH [JSON]: as the invite client, under the realm's admin API.
call() {
  local want=$1 method=$2 path=$3 got
  got=$(curl -sS -o "$out" -w '%{http_code}' -X "$method" -H 'Content-Type: application/json' \
    ${4:+--data "$4"} -K - "$base/admin/realms/lms$path" <<<"header = \"Authorization: Bearer $token\"")
  [[ "$got" == "$want" ]] || fail "$method $path answered $got, expected $want"
}
out=$(mktemp)

echo '== Start-up makes the client'
SIGN_IN_ACCOUNTS_CLIENT_SECRET=$(openssl rand -hex 32)
start lms-accounts 'LMS invite client applied.'
first=$SIGN_IN_ACCOUNTS_CLIENT_SECRET
token=$(client_token "$first" | jq -er .access_token) || fail 'the client cannot sign in'

echo '== It can do what an invite needs'
call 201 POST /users '{"username":"new@example.test","email":"new@example.test","enabled":true,"emailVerified":true,"requiredActions":["UPDATE_PROFILE"]}'
call 200 GET '/users?email=new@example.test&exact=true'
user=$(jq -er '.[0].id' "$out")
jq -e '.[0].requiredActions == ["UPDATE_PROFILE"]' "$out" >/dev/null || fail 'the account does not ask for a name'
call 200 GET "/users/$user/credentials"
call 200 GET "/users/$user/federated-identity"
call 200 GET "/users/$user/role-mappings/realm"
call 200 GET "/users/$user/role-mappings/realm/available"
admin_role=$(jq -ec '[.[] | select(.name == "lms-admin")] | select(length == 1)' "$out") || fail 'no lms-admin role to give'
call 204 POST "/users/$user/role-mappings/realm" "$admin_role"
call 204 PUT "/users/$user/reset-password" '{"type":"password","value":"a-test-password","temporary":false}'

echo '== It can do nothing else'
call 403 GET /clients
call 403 PUT '' '{"displayName":"changed"}'
call 403 POST /roles '{"name":"another"}'
token_with "grant_type=password&client_id=lms-accounts&client_secret=$first&username=new@example.test&password=a-test-password" |
  jq -e '.error == "unauthorized_client"' >/dev/null || fail 'a person can sign in through this client'

echo '== A new secret replaces the old one at the next start'
SIGN_IN_ACCOUNTS_CLIENT_SECRET=$(openssl rand -hex 32)
start lms-accounts 'LMS invite client applied.'
client_token "$first" | jq -e '.error == "unauthorized_client" or .error == "invalid_client"' >/dev/null ||
  fail 'the old secret still works'
token=$(client_token "$SIGN_IN_ACCOUNTS_CLIENT_SECRET" | jq -er .access_token) || fail 'the new secret does not work'
call 200 GET "/users/$user/credentials"

echo '== The web app keeps its own client'
start lms-web 'SIGN_IN_ACCOUNTS_CLIENT_ID must be a new client'
token_with "grant_type=client_credentials&client_id=lms-web&client_secret=$SIGN_IN_ACCOUNTS_CLIENT_SECRET" |
  jq -e 'has("error")' >/dev/null || fail 'lms-web was changed'
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$base/realms/lms/protocol/openid-connect/auth?client_id=lms-web&response_type=code&scope=openid&redirect_uri=http://localhost:3000/auth/callback&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256") == 200 ]] ||
  fail 'the sign-in page of lms-web does not open'

# Clients made by hand, as another system or an operator would. kcadm reads KC_CLI_PASSWORD.
make_client() {
  docker exec -i -e KC_CLI_PASSWORD="$KC_BOOTSTRAP_ADMIN_PASSWORD" invite-auth \
    /opt/keycloak/bin/kcadm.sh create clients -f - --no-config --server $base --realm master \
    --user admin -r lms >/dev/null 2>&1 <<JSON || fail "could not make $1"
{"clientId":"$1","secret":"$2","publicClient":false,"serviceAccountsEnabled":true,"standardFlowEnabled":false,
 "directAccessGrantsEnabled":false,"defaultClientScopes":["basic","roles","kc-admin-api"]}
JSON
}
sign_in() { token_with "grant_type=client_credentials&client_id=$1&client_secret=$2"; }

echo "== Another system's service client keeps its secret and gets no rights"
theirs=$(openssl rand -hex 32)
make_client scim-reader "$theirs"
by_hand=$(openssl rand -hex 32)
make_client made-by-hand "$by_hand"
start scim-reader 'SIGN_IN_ACCOUNTS_CLIENT_ID must be a new client: this one'
token=$(sign_in scim-reader "$theirs" | jq -er .access_token) || fail 'its own secret no longer works'
call 403 GET '/users?email=new@example.test&exact=true'

echo '== A client made by hand is taken on, and then follows the setting'
SIGN_IN_ACCOUNTS_CLIENT_SECRET=$by_hand
start made-by-hand 'LMS invite client applied.'
SIGN_IN_ACCOUNTS_CLIENT_SECRET=$(openssl rand -hex 32)
start made-by-hand 'LMS invite client applied.'
token=$(sign_in made-by-hand "$SIGN_IN_ACCOUNTS_CLIENT_SECRET" | jq -er .access_token) || fail 'it did not get the new secret'
call 200 GET "/users/$user/credentials"
rm -f "$out"
echo 'All passed.'
