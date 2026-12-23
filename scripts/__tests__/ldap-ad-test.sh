#!/usr/bin/env bash
# Disposable Samba AD DC and Keycloak. Only Keycloak publishes a loopback port.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/__tests__/ldap-test-common.sh

# Include all four character classes for AD's complexity policy.
LDAP_BIND_CREDENTIAL="Aa1!$LDAP_BIND_CREDENTIAL"
LDAP_TEST_PASSWORD="Aa1!$LDAP_TEST_PASSWORD"
compose+=(-f deploy/compose/ldap-ad-test.yml)
export AD_TLS_DIR KEYCLOAK_CA
AD_TLS_DIR=$(mktemp -d)
KEYCLOAK_CA="$AD_TLS_DIR/unrelated.pem"
cleanup() {
  local failed=$? status=0
  if (( failed != 0 )); then
    # Generated passwords must not reach the CI log.
    "${compose[@]}" logs --no-color --tail 60 dc keycloak 2>&1 |
      sed -f <(printf 's/%s/[redacted]/g\n' "$LDAP_BIND_CREDENTIAL" "$LDAP_TEST_PASSWORD") >&2 || true
  fi
  "${compose[@]}" down -v --remove-orphans --rmi local || status=$?
  rm -rf "$AD_TLS_DIR"
  return "$status"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

# Only public certificates are readable by the non-root Keycloak process.
(
  cd "$AD_TLS_DIR"
  umask 077
  for ca in ca unrelated; do
    openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=$ca" \
      -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,keyCertSign,cRLSign' \
      -keyout "$ca.key" -out "$ca.pem" 2>/dev/null
  done
  openssl req -new -newkey rsa:2048 -nodes -subj /CN=dc.example.test \
    -keyout server.key -out server.csr 2>/dev/null
  openssl x509 -req -in server.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 1 \
    -out server.pem -extfile <(printf '%s\n' 'subjectAltName=DNS:dc.example.test' 'extendedKeyUsage=serverAuth')
  chmod 644 ca.pem unrelated.pem
)

export LDAP_VENDOR=ad LDAP_CONNECTION_URL=ldaps://dc.example.test:636
export LDAP_BIND_DN=CN=reader,CN=Users,DC=example,DC=test
export LDAP_USERS_DN=OU=People,DC=example,DC=test LDAP_GROUPS_DN=OU=Groups,DC=example,DC=test

# Keycloak's own "Test connection" button.
connection_status() {
  jq -n '{action: "testConnection", connectionUrl: env.LDAP_CONNECTION_URL, authType: "simple",
    useTruststoreSpi: "always", startTls: "false", connectionTimeout: "5000"}' |
    curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $KEYCLOAK_ADMIN_TOKEN" \
      -H 'Content-Type: application/json' -d @- "$KEYCLOAK_URL/admin/realms/lms/testLDAPConnection"
}

echo 'Checking that Keycloak rejects the DC certificate with an unrelated CA'
"${compose[@]}" up -d --build --wait --wait-timeout 240 dc keycloak
login_admin
if node scripts/apply-ldap.mjs; then
  echo 'Unexpectedly trusted the DC certificate' >&2
  exit 1
fi
# An unrelated installer failure must not satisfy the negative test. The same connection
# test passes below, where only the CA differs.
[[ $(connection_status) == 400 ]]
if ! "${compose[@]}" logs --no-color keycloak 2>&1 |
  grep -Ei 'PKIX path building failed|unable to find valid certification path' >/dev/null; then
  echo 'Connection failed without a Keycloak certificate trust error' >&2
  exit 1
fi

# Keycloak keeps its data when recreated, so remove what the refused run left behind.
stale=$(admin 'components?name=lms-ldap' | jq -er '.[0].id')
admin "components/$stale" -X DELETE

echo 'Trusting the issuing CA and syncing nested OUs'
KEYCLOAK_CA="$AD_TLS_DIR/ca.pem"
"${compose[@]}" up -d --no-deps --force-recreate --wait --wait-timeout 240 keycloak
login_admin
[[ $(connection_status) == 204 ]]
sync=$(node scripts/apply-ldap.mjs)
provider=$(jq -er 'select(.groups.added + .groups.updated == 1 and .users.added == 3) | .providerId' <<<"$sync")
admin "components/$provider" | jq -e '.config | .usernameLDAPAttribute == ["sAMAccountName"]
  and .rdnLDAPAttribute == ["cn"] and .uuidLDAPAttribute == ["objectGUID"]' >/dev/null
admin "components?parent=$provider" | jq -e 'any(.[]; .providerId == "msad-user-account-control-mapper")' >/dev/null

samba_tool() {
  "${compose[@]}" exec -T dc samba-tool "$@"
}

samba_tool computer show workstation --attributes=sAMAccountName |
  grep -i '^dn: CN=workstation,OU=Class,OU=People,' >/dev/null
admin 'users?username=workstation%24&exact=true' | jq -e 'length == 0' >/dev/null

alice=$(alice_id "$provider")
guid=$(samba_tool user show alice --attributes=objectGUID | awk '/^objectGUID: / {print $2}')
[[ -n "$guid" ]]
check_identity() {
  admin "users/$alice" | jq -e --arg guid "$guid" --arg ou "$1" '
    (.attributes.LDAP_ID[0] | ascii_downcase) == ($guid | ascii_downcase) and
    (.attributes.LDAP_ENTRY_DN[0] | ascii_downcase) == "cn=student 01,ou=\($ou),ou=people,dc=example,dc=test"' >/dev/null
  check_membership "$alice"
  check_sign_in "$alice"
}

echo 'Checking profile, membership, password and MSAD account controls'
create_test_client
check_identity class
assert_denied alice "$(openssl rand -hex 16)"
control=$(samba_tool user show bob --attributes=userAccountControl | awk '/^userAccountControl: / {print $2}')
(( control & 2 )) # ACCOUNTDISABLE
admin 'users?username=bob&exact=true' | jq -e --arg provider "$provider" '
  length == 1 and .[0].federationLink == $provider and .[0].enabled == false' >/dev/null
assert_denied bob "$LDAP_TEST_PASSWORD"
samba_tool user show carol --attributes=pwdLastSet | grep -i '^pwdLastSet: 0$' >/dev/null
assert_denied carol "$LDAP_TEST_PASSWORD"
carol=$(admin 'users?username=carol&exact=true' | jq -er --arg provider "$provider" '
  select(length == 1) | .[0] | select(.federationLink == $provider and .enabled == true
    and (.requiredActions | index("UPDATE_PASSWORD") == null)) | .id')
admin "users/$carol/groups" | jq -e 'all(.[]; .path != "/learners")' >/dev/null

echo 'Moving Alice and checking the same objectGUID, Keycloak ID and token subject after sync'
samba_tool user move alice "OU=Moved,$LDAP_USERS_DN"
admin "user-storage/$provider/sync?action=triggerFullSync" -X POST |
  jq -e '.failed == 0 and .added == 0 and .updated == 3 and (.ignored | not)' >/dev/null
[[ $(alice_id "$provider") == "$alice" ]]
check_identity moved
echo 'AD sign-in passed.'
