#!/bin/bash
# Creates an account in the lms realm: the first LMS admin's, or with an email address, that
# person's. Run it inside the Keycloak container, or use scripts/first-admin.sh with Compose.
# See docs/deploy.md. Usage: create-first-admin.sh [EMAIL [--admin]]
# An admin's account also gets the role that asks for a one-time code, unless REQUIRE_ADMIN_MFA is
# false. Use the value the API has. It never changes an account that already exists.
set +x
set -euo pipefail
# Letter ranges below mean plain English letters, whatever the container's language is.
export LC_ALL=C

fail() { echo "ERROR: $*" >&2; exit 1; }

usage="Usage: create-first-admin.sh [EMAIL [--admin]]"
if [[ $# == 0 ]]; then
  who=first email=${BOOTSTRAP_ADMIN_EMAIL:-}
  wanted="Set BOOTSTRAP_ADMIN_EMAIL to one email address"
else
  [[ $# == 1 || ( $# == 2 && "$2" == --admin ) ]] || fail "$usage"
  who=person email=$1 wanted=$usage
  [[ $# == 1 ]] || who=admin
fi
# The address goes into JSON below, so quotes, backslashes and control characters stay out.
[[ "$email" =~ ^[A-Za-z0-9.\!#\$%\&\'*+/=?^_\`{|}~-]+@[A-Za-z0-9.-]+$ ]] ||
  fail "$wanted"
# As the API reads it: only false means no.
code=yes
[[ ${REQUIRE_ADMIN_MFA:-} != false ]] || code=no
[[ $who != person ]] || code=no
[[ -n "${KC_BOOTSTRAP_ADMIN_PASSWORD:-}" ]] || fail "KC_BOOTSTRAP_ADMIN_PASSWORD is not set"

# kcadm reads KC_CLI_PASSWORD. Credentials stay out of arguments and tokens off disk.
export KC_CLI_PASSWORD=$KC_BOOTSTRAP_ADMIN_PASSWORD
path=${KC_HTTP_RELATIVE_PATH:-} path=${path#/} path=${path%/}
auth=(--no-config --server "http://127.0.0.1:${KC_HTTP_PORT:-8080}${path:+/$path}"
  --realm master --user "${KC_BOOTSTRAP_ADMIN_USERNAME:-temp-admin}" -r lms)
PATH="$PATH:/opt/keycloak/bin"
# Every call prints a "Logging into" line that says nothing useful here.
kc() {
  local verb=$1; shift
  kcadm.sh "$verb" "$@" "${auth[@]}" 2> >(grep -v '^Logging into ' >&2)
}

found=$(kc get users -q "username=$email" -q exact=true --fields id --format csv --noquotes </dev/null) &&
  found+=$(kc get users -q "email=$email" -q exact=true --fields id --format csv --noquotes </dev/null) ||
  fail "Keycloak did not accept the request. Check that it is running and that the bootstrap administrator still exists."
[[ -z "$found" ]] ||
  fail "An account with this email already exists. Nothing was changed. Use the Keycloak console to change it."

# The account stays disabled until its role and password are in place. UPDATE_PROFILE asks for the
# name. Keycloak's own check for a missing one opens the page with both fields marked as wrong.
id=$(kc create users -i -f - <<<"{\"username\":\"$email\",\"email\":\"$email\",\"emailVerified\":true,\"enabled\":false,\"requiredActions\":[\"UPDATE_PROFILE\"]}") ||
  fail "Keycloak did not create the account"
[[ "$id" =~ ^[a-zA-Z0-9-]+$ ]] || fail "Keycloak did not return the new account's ID"
undo() {
  kc delete "users/$id" </dev/null >/dev/null 2>&1 ||
    echo "The unfinished account is disabled. Delete it in the Keycloak console before trying again." >&2
}
trap undo EXIT

if [[ $code == yes ]]; then
  kc add-roles --uid "$id" --rolename lms-admin </dev/null || fail "Could not give the account the lms-admin role"
fi
password=$(head -c 18 /dev/urandom | base64 | tr '+/' '-_')
kc update "users/$id/reset-password" -n -f - <<<"{\"type\":\"password\",\"value\":\"$password\",\"temporary\":true}" ||
  fail "Could not set the temporary password"
kc update "users/$id" -s enabled=true </dev/null || fail "Could not turn the account on"
trap - EXIT

url=${LMS_WEB_URL:+${LMS_WEB_URL%/}}
title="The account is ready." address=$url/
send="Give this person the password by phone or in person, not in the same message as the address.
It is shown only this once. If it no longer works for them, someone else may have used it: delete
the account and start again."
case $who-$code in
  first-no)
    title="The first admin account is ready." address=$url/admin
    steps="The password is shown only this once.

1. Open the address, select Sign in and use the email and temporary password.
2. Enter your name, then choose your own password. The admin pages open after this."
    ;;
  first-yes)
    title="The first admin account is ready." address=$url/admin
    steps="The password is shown only this once. Have an authenticator app ready on your phone.

1. Open the address, select Sign in and use the email and temporary password.
2. Enter your name, scan the QR code, then choose your own password.
3. When you are asked for a code again, wait for a new one in the app. The admin pages open after this."
    ;;
  admin-no)
    steps="$send

1. Add them under People in the LMS with this email address, without an admin role for now.
2. They open the address, select Sign in and use the email and temporary password.
3. They enter their name, then choose their own password.
4. Ask them whether that worked. Only then give them their admin role in the LMS.
5. They open $url/admin."
    ;;
  admin-yes)
    title="The account is ready. It has the lms-admin role, so Keycloak asks for a one-time code."
    steps="$send

1. Add them under People in the LMS with this email address, without an admin role for now.
2. They open the address, select Sign in and use the email and temporary password.
3. They enter their name, scan the QR code with an authenticator app, then choose their own password.
4. Ask them whether that worked. Only then give them their admin role in the LMS.
5. They open $url/admin and enter a new code from the app when they are asked for one."
    ;;
  person-no)
    steps="$send

1. Add them under People in the LMS with this email address, if they are not there yet.
2. They open the address, select Sign in and use the email and temporary password.
3. They enter their name, then choose their own password."
    ;;
esac

cat <<END

$title

  Address:            $address
  Email:              $email
  Temporary password: $password

$steps
END
