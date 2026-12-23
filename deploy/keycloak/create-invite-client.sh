#!/bin/bash
# Makes the service client the API uses to create people's sign-in accounts, in a running lms
# realm, and keeps its secret as set. See "Accounts made by an invite" in docs/deploy.md.
set +x
set -euo pipefail

fail() { echo "ERROR: $*" >&2; exit 1; }

id=${SIGN_IN_ACCOUNTS_CLIENT_ID:-} secret=${SIGN_IN_ACCOUNTS_CLIENT_SECRET:-}
# Both go into JSON as they are, and Keycloak keeps the client's own account in lower case.
[[ "$id" =~ ^[a-z0-9][a-z0-9._-]{0,99}$ ]] ||
  fail 'SIGN_IN_ACCOUNTS_CLIENT_ID must be lower-case letters, digits, dots, dashes or underscores'
[[ "$secret" =~ ^[A-Za-z0-9._~+/=-]{24,200}$ ]] ||
  fail 'SIGN_IN_ACCOUNTS_CLIENT_SECRET must be 24 to 200 letters, digits or . _ ~ + / = - (try: openssl rand -hex 32)'

# kcadm reads KC_CLI_PASSWORD. The client's secret goes in on standard input, so neither is ever
# on a command line, and no token is kept on disk.
PATH="$PATH:/opt/keycloak/bin"
admin() {
  local verb=$1
  shift
  kcadm.sh "$verb" "$@" --no-config --server "${KEYCLOAK_URL:-http://localhost:8080}" \
    --realm master --user "${KEYCLOAK_ADMIN_USER:-admin}" -r lms
}

# The mark this script leaves on the client it makes, so it knows the client again.
mark=lms.invite-client
found=$(admin get clients -q "clientId=$id")
has() { [[ "$found" =~ \"$1\"[[:space:]]*:[[:space:]]*$2 ]]; }

if ! has clientId "\"${id//./\\.}\""; then
  [[ "${found//[[:space:]]/}" == "[]" ]] || fail "Keycloak did not answer with a list of clients"
  # `basic` and `roles` put the account and its role in the token. From Keycloak 26.8.2 the admin
  # API also wants `kc-admin-api`; an older one has no such scope and leaves it out.
  admin create clients -f - <<JSON
{
  "clientId": "$id",
  "name": "LMS invites",
  "description": "Lets the LMS make sign-in accounts for invited people. Made at start-up.",
  "protocol": "openid-connect",
  "secret": "$secret",
  "publicClient": false,
  "serviceAccountsEnabled": true,
  "standardFlowEnabled": false,
  "implicitFlowEnabled": false,
  "directAccessGrantsEnabled": false,
  "defaultClientScopes": ["basic", "roles", "kc-admin-api"],
  "optionalClientScopes": [],
  "attributes": { "$mark": "true" }
}
JSON
else
  # Never touch a client that people sign in through, such as lms-web.
  has publicClient false && has bearerOnly false && has serviceAccountsEnabled true &&
    has standardFlowEnabled false && has implicitFlowEnabled false &&
    has directAccessGrantsEnabled false ||
    fail 'SIGN_IN_ACCOUNTS_CLIENT_ID must be a new client, or one with service account roles only'
  [[ "$found" =~ ^[[:space:]]*\[[[:space:]]*\{[[:space:]]*\"id\"[[:space:]]*:[[:space:]]*\"([a-zA-Z0-9_-]+)\" ]] ||
    fail 'Keycloak did not answer with the id of the client first'
  client="clients/${BASH_REMATCH[1]}" current=
  if [[ "$found" =~ \"secret\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then current=${BASH_REMATCH[1]}; fi
  if has "${mark//./\\.}" '"true"'; then
    if [[ "$current" != "$secret" ]]; then
      admin update "$client" --merge -f - <<<"{\"secret\": \"$secret\"}"
    fi
  else
    # Made by hand with the guide, or another system's. Only the first has the secret that is set
    # here, so that is what tells them apart: any other keeps its secret and gets no rights.
    [[ "$current" == "$secret" ]] ||
      fail 'SIGN_IN_ACCOUNTS_CLIENT_ID must be a new client: this one was not made here and has another secret'
    has defaultClientScopes '\[[^]]*"kc-admin-api"' ||
      fail 'SIGN_IN_ACCOUNTS_CLIENT_ID must be a client with the default scope kc-admin-api, see docs/deploy.md'
    admin update "$client" -s "attributes.\"$mark\"=true"
  fi
fi

# The one right it needs. Giving it again changes nothing.
admin add-roles --uusername "service-account-$id" --cclientid realm-management --rolename manage-users
