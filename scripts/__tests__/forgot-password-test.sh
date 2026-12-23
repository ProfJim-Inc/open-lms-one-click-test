#!/usr/bin/env bash
# "Forgot password?" on a real Keycloak, from a start without a mail server to one with it and
# back. Each forgot-password-*-test.py holds one part. All of them run, also after one failed.
# Needs Docker, Node, Python, curl, jq and openssl, and ports 4000, 8025 and 8080.
set +x
set -euo pipefail
cd "$(dirname "$0")/../.."

source scripts/__tests__/ldap-test-common.sh
export LDAP_ADMIN_PASSWORD LDAP_CONFIG_PASSWORD SIGN_IN_ACCOUNTS_CLIENT_SECRET TEST_MAIL_LOGIN
LDAP_ADMIN_PASSWORD=$(openssl rand -hex 16)
LDAP_CONFIG_PASSWORD=$(openssl rand -hex 16)
SIGN_IN_ACCOUNTS_CLIENT_SECRET=$(openssl rand -hex 32)
mail_password=$(openssl rand -hex 16)
TEST_MAIL_LOGIN="lms-mail:$mail_password"
export SIGN_IN_ACCOUNTS_URL=http://keycloak:8080 SIGN_IN_ACCOUNTS_CLIENT_ID=lms-accounts
export BOOTSTRAP_ADMIN_EMAIL=reset-admin@example.test

work=$(mktemp -d)
export TEST_MAIL_CERTS="$work/certs" TEST_REALM_FILE="$work/lms-realm.json"
compose+=(-f deploy/compose/forgot-password-test.yml --profile ldap-test)
export TEST_COMPOSE="${compose[*]}"
failed=0

# Ids and states only: no address, link, code or anything as long as a token.
redacted() {
  sed -E -e 's#https?://[^ "]+#[link]#g' -e 's#[^ "=,<>]+@[^ "=,<>]+#[address]#g' \
    -e 's#[A-Za-z0-9_-]{40,}#[removed]#g' -e 's#\b[0-9]{6}\b#[digits]#g'
}
cleanup() {
  local status=$?
  if (( status != 0 )); then
    "${compose[@]}" logs --no-color --no-log-prefix --tail=80 keycloak 2>&1 | redacted || true
    "${compose[@]}" logs --no-color --no-log-prefix --tail=15 api mail 2>&1 | redacted || true
  fi
  "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

start() { "${compose[@]}" up -d --quiet-pull --wait --wait-timeout 300 "$@"; }
check() { python3 -u "scripts/__tests__/forgot-password-$1-test.py" "${@:2}" || failed=1; }

# A certificate for the catcher, and the realm file as it was before the reset was added to it.
mkdir "$TEST_MAIL_CERTS"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=mail -addext subjectAltName=DNS:mail \
  -keyout "$TEST_MAIL_CERTS/mail.key" -out "$TEST_MAIL_CERTS/mail.pem" 2>/dev/null
jq 'def ours: .alias | startswith("LMS reset");
  del(.emailTheme, .resetCredentialsFlow)
  | .authenticationFlows |= map(select(ours | not))
  | .authenticatorConfig |= map(select(ours | not))' deploy/keycloak/lms-realm.json >"$TEST_REALM_FILE"
chmod -R a+rX "$work"

"${compose[@]}" build --quiet api &
building=$!

echo '== Without a mail server'
start keycloak mail openldap
login_admin
LDAP_CONNECTION_URL=ldap://openldap:1389 LDAP_VENDOR=openldap \
  LDAP_BIND_DN=cn=readonly,dc=example,dc=test LDAP_USERS_DN=ou=people,dc=example,dc=test \
  LDAP_GROUPS_DN=ou=groups,dc=example,dc=test node scripts/apply-ldap.mjs >/dev/null
check switch off

echo '== With a mail server, on the realm that is already there'
export SMTP_HOST=mail SMTP_PORT=1025 SMTP_USER=lms-mail SMTP_PASSWORD="$mail_password"
export MAIL_FROM='Open LMS <no-reply@example.test>'
start keycloak
check switch on
check upgrade
check link
check code
check company
wait "$building"
start api
check invite

echo '== Switched off by an administrator, then another start'
check switch off-by-hand
start --force-recreate keycloak
check switch off-after-start

echo '== The mail server taken away again'
unset SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD MAIL_FROM
start keycloak
check switch off-again

if (( failed )); then
  echo 'Some checks failed: see the FAIL lines above.' >&2
  exit 1
fi
echo 'All passed.'
