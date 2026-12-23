#!/usr/bin/env bash
# Creates the first admin's account on a running Compose install and prints a temporary password.
# It uses the BOOTSTRAP_ADMIN_EMAIL that the API started with, so both always agree.
# With an email address it creates that person's account instead. --admin is for someone who
# gets an admin role in the LMS: they are asked for a one-time code, unless the API runs with
# REQUIRE_ADMIN_MFA=false. Not for people who sign in through a school or LDAP directory
# (docs/deploy.md).
set +x
set -euo pipefail

fail() { echo "ERROR: $*" >&2; exit 1; }
[[ $# == 0 || ( $# == 1 && "$1" != -* ) || ( $# == 2 && "$1" != -* && "$2" == --admin ) ]] ||
  fail "Usage: scripts/first-admin.sh [EMAIL [--admin]] (without EMAIL, set BOOTSTRAP_ADMIN_EMAIL in .env first)"

root=$(cd "$(dirname "$0")/.." && pwd)
compose=(docker compose -f "$root/deploy/compose/docker-compose.yml"
  --env-file "${COMPOSE_ENV_FILE:-$root/.env}")

settings=$("${compose[@]}" exec -T api node -p \
  'const { BOOTSTRAP_ADMIN_EMAIL: email = "", LMS_WEB_URL: web = "", REQUIRE_ADMIN_MFA: code } = process.env; [email.trim(), web.trim(), code !== "false"].join("\n")' </dev/null) ||
  fail "The API is not running. Start the services first (README.md)."
{ read -r email; read -r web_url; read -r mfa; } <<<"$settings"
[[ $# -gt 0 || -n "$email" ]] || fail "Set BOOTSTRAP_ADMIN_EMAIL in .env, then run the start command again (README.md)."

exec "${compose[@]}" exec -T -e "BOOTSTRAP_ADMIN_EMAIL=$email" -e "LMS_WEB_URL=$web_url" -e "REQUIRE_ADMIN_MFA=$mfa" \
  keycloak bash /opt/keycloak/bin/create-first-admin.sh "$@" </dev/null
