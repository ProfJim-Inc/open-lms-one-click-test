#!/bin/bash
# Makes the first admin's account in the lms realm when Keycloak starts, with FIRST_ADMIN_PASSWORD
# as a password for one use. For installs that nobody opens a shell on, such as Render.
# It does this once: a mark in the realm says it was done, so an admin who was deleted later stays
# deleted. It never changes an account that exists.
# The account also gets the role that asks for a one-time code, unless REQUIRE_ADMIN_MFA is false.
# Use the value the API has.
# See "Create the first admin" in docs/deploy.md.
set +x
set -euo pipefail
# Letter ranges below mean plain English letters, whatever the container's language is.
export LC_ALL=C

fail() { echo "ERROR: $*" >&2; exit 1; }

email=${BOOTSTRAP_ADMIN_EMAIL:-} password=${FIRST_ADMIN_PASSWORD:-}
# Both go into JSON as they are, so quotes, backslashes and control characters stay out.
[[ "$email" =~ ^[A-Za-z0-9.\!#\$%\&\'*+/=?^_\`{|}~-]+@[A-Za-z0-9.-]+$ ]] ||
  fail 'BOOTSTRAP_ADMIN_EMAIL must be one email address'
[[ "$password" =~ ^[A-Za-z0-9._~+/=-]{16,200}$ ]] ||
  fail 'FIRST_ADMIN_PASSWORD must be 16 to 200 letters, digits or . _ ~ + / = - (try: openssl rand -hex 16)'

PATH="$PATH:/opt/keycloak/bin"
admin_cli=(--no-config --server "${KEYCLOAK_URL:-http://localhost:8080}" --realm master
  --user "${KEYCLOAK_ADMIN_USER:-admin}" -r lms)
MARK=lms.first-admin
realm=$(kcadm.sh get realms/lms "${admin_cli[@]}")
if [[ "$realm" =~ \"$MARK\"[[:space:]]*:[[:space:]]*\"true\" ]]; then exit 0; fi
mark_done() { kcadm.sh update realms/lms -s "attributes.\"$MARK\"=true" "${admin_cli[@]}"; }

# An admin someone made by hand counts too. With the one-time code off, they lack this role.
admins=$(kcadm.sh get roles/lms-admin/users --fields id --limit 1 "${admin_cli[@]}")
if [[ "$admins" == *'"id"'* ]]; then
  mark_done
  exit 0
fi

# As the API reads it: only false means no. Without the role, an API that asks locks this admin out.
roles='"lms-admin", "default-roles-lms"'
[[ ${REQUIRE_ADMIN_MFA:-} != false ]] || roles='"default-roles-lms"'

# One import, so a stop halfway can never leave an account without its role. Keycloak gives
# imported accounts only the roles named here, so its own default role is named too.
kcadm.sh create partialImport -f - "${admin_cli[@]}" <<JSON
{
  "ifResourceExists": "SKIP",
  "users": [{
    "username": "$email",
    "email": "$email",
    "emailVerified": true,
    "enabled": true,
    "credentials": [{ "type": "password", "value": "$password", "temporary": true }],
    "requiredActions": ["UPDATE_PASSWORD", "UPDATE_PROFILE"],
    "realmRoles": [$roles]
  }]
}
JSON
mark_done
