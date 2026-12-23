#!/bin/bash
# Apply to a running lms realm. Defaults match lms-realm.json. See docs/deploy.md.
set -euo pipefail

fail() { echo "ERROR: $*" >&2; exit 1; }

seconds() {
  local name=$1 minimum=$3 maximum=${4:-2147483647} value
  value=${!name-$2}
  # Bound the digit count before doing arithmetic. Keycloak accepts signed 32-bit integers.
  if [[ ! "$value" =~ ^[1-9][0-9]{0,9}$ ]] || (( value < minimum || value > maximum )); then
    fail "$name must be a positive integer in seconds ($minimum to $maximum)"
  fi
  echo "$value"
}

# Variable, default, minimum, optional maximum.
idle=$(seconds LMS_SSO_IDLE_SECONDS 1800 300)
max=$(seconds LMS_SSO_MAX_SECONDS 36000 900)
remember_idle=$(seconds LMS_REMEMBER_ME_IDLE_SECONDS 1800 300)
remember_max=$(seconds LMS_REMEMBER_ME_MAX_SECONDS 36000 900)
access=$(seconds LMS_ACCESS_TOKEN_SECONDS 300 60 3600)
offline_idle=$(seconds LMS_OFFLINE_IDLE_SECONDS 1800 300)
offline_max=$(seconds LMS_OFFLINE_MAX_SECONDS 36000 900)

(( idle <= max )) || fail "LMS_SSO_IDLE_SECONDS must be <= LMS_SSO_MAX_SECONDS"
(( remember_idle <= remember_max )) || fail "LMS_REMEMBER_ME_IDLE_SECONDS must be <= LMS_REMEMBER_ME_MAX_SECONDS"
(( offline_idle <= offline_max )) || fail "LMS_OFFLINE_IDLE_SECONDS must be <= LMS_OFFLINE_MAX_SECONDS"
(( access <= idle )) || fail "LMS_ACCESS_TOKEN_SECONDS must be <= LMS_SSO_IDLE_SECONDS"
(( access <= remember_idle )) || fail "LMS_ACCESS_TOKEN_SECONDS must be <= LMS_REMEMBER_ME_IDLE_SECONDS"

# kcadm reads KC_CLI_PASSWORD or prompts. Keep credentials off the command line and
# tokens off disk. kcadm merges these fields into the current realm. Do not add -n: that
# sends them alone, and Keycloak then resets the realm's device-code settings.
PATH="$PATH:/opt/keycloak/bin"
exec kcadm.sh update realms/lms --no-config \
  --server "${KEYCLOAK_URL:-http://localhost:8080}" --realm master --user "${KEYCLOAK_ADMIN_USER:-admin}" \
  -s "ssoSessionIdleTimeout=$idle" \
  -s "ssoSessionMaxLifespan=$max" \
  -s "ssoSessionIdleTimeoutRememberMe=$remember_idle" \
  -s "ssoSessionMaxLifespanRememberMe=$remember_max" \
  -s "accessTokenLifespan=$access" \
  -s "offlineSessionIdleTimeout=$offline_idle" \
  -s "offlineSessionMaxLifespan=$offline_max" \
  -s "offlineSessionMaxLifespanEnabled=true"
