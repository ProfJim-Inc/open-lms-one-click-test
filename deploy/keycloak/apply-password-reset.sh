#!/bin/bash
# Turns "Forgot password?" on in a running lms realm when a mail server is set, and off again once
# it is taken away. Runs at every start. See "Forgotten passwords" in docs/deploy.md.
set +x
set -euo pipefail
shopt -s inherit_errexit # A refused setting stops the script from inside $(...) too.

fail() { echo "ERROR: $*" >&2; exit 1; }

# kcadm reads KC_CLI_PASSWORD. The mail password goes in on standard input, so neither is ever on
# a command line, and no token is kept on disk. Without it kcadm would ask at every single step.
[[ -n "${KC_CLI_PASSWORD:-}" ]] || fail "Set KC_CLI_PASSWORD to the administrator's password"
PATH="$PATH:/opt/keycloak/bin"
admin() {
  local verb=$1
  shift
  kcadm.sh "$verb" "$@" --no-config --server "${KEYCLOAK_URL:-http://localhost:8080}" \
    --realm master --user "${KEYCLOAK_ADMIN_USER:-admin}" -r lms
}

here=$(dirname "$0")
# shellcheck source=deploy/keycloak/password-reset-mail.sh
source "$here/password-reset-mail.sh"
# shellcheck source=deploy/keycloak/password-reset-flow.sh
source "$here/password-reset-flow.sh"

# Tells a reset that was turned on here from one an administrator set up by hand.
MARK=lms.password-reset
# The one place that says how long a reset link works. It changes no other link of Keycloak's.
LINK_SECONDS=1800
# As short as a password chosen through an invite may be (INVITE_LIMITS in the contracts).
SHORTEST_PASSWORD=8

realm_has() { [[ "$realm" =~ \"$1\"[[:space:]]*:[[:space:]]*$2 ]]; }

is_ours() { realm_has "${MARK//./\\.}" '"on"'; }
is_allowed() { realm_has resetPasswordAllowed true; }
has_mail_server() { realm_has smtpServer '\{[[:space:]]*"'; }
# Our mark on a reset that is off means someone switched it off in Keycloak. The mark stays, so
# every later start knows.
LEFT_OFF='left alone: an administrator turned it off'

# The last line each of these prints is what the start log says about the reset.
turn_on() {
  local mail in_use=false rules=
  mail=$(mail_server_json)
  realm=$(admin get realms/lms)
  if is_allowed && ! is_ours; then
    echo 'left alone: it was set up by hand'
    return
  fi
  if is_ours && ! is_allowed; then
    echo "$LEFT_OFF"
    return
  fi
  if realm_has resetCredentialsFlow "\"$RESET_FLOW\""; then in_use=true; fi
  ensure_reset_flow "$in_use"
  # Without any rule a reset would take a single letter. An administrator's own rules stay.
  if ! realm_has passwordPolicy '"[^"]'; then
    rules="\"passwordPolicy\": \"length($SHORTEST_PASSWORD)\","
  fi
  admin update realms/lms --merge -f - <<JSON
{
  "resetPasswordAllowed": true,
  "resetCredentialsFlow": "$RESET_FLOW",
  "emailTheme": "open-lms",
  $rules
  "smtpServer": $mail,
  "attributes": {
    "actionTokenGeneratedByUserLifespan.reset-credentials": "$LINK_SECONDS",
    "$MARK": "on"
  }
}
JSON
  echo 'turned on'
}

turn_off() {
  realm=$(admin get realms/lms)
  if is_ours && is_allowed; then
    admin update realms/lms -s resetPasswordAllowed=false -s 'smtpServer={}' -s "attributes.\"$MARK\"=off"
    echo 'turned off'
  elif is_ours && has_mail_server; then
    admin update realms/lms -s 'smtpServer={}'
    echo "$LEFT_OFF"
  else
    echo unchanged
  fi
}

if mail_is_set; then turn_on; else turn_off; fi
