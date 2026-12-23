#!/usr/bin/env bash
# Run on every Compose up, including installations with an existing pg volume.
set +x
set -euo pipefail
sql=(psql -X -w -v ON_ERROR_STOP=1 -qAt)
if [[ ${1:-} == migrate ]]; then
  exists=$("${sql[@]}" -c "SELECT to_regnamespace('keycloak') IS NOT NULL")
  if [[ $exists != f ]]; then
    echo 'Refusing to import over an existing Keycloak schema.' >&2
    exit 1
  fi
fi

# psql hashes the password locally. Neither the password nor a SQL literal containing
# it goes through argv. Keep the cluster role (and its password) across restores.
exists=$("${sql[@]}" -c "SELECT EXISTS (SELECT FROM pg_roles WHERE rolname='keycloak')")
if [[ $exists == f ]]; then
  printf '%s\n%s\n' "$KC_DB_PASSWORD" "$KC_DB_PASSWORD" |
    "${sql[@]}" -c BEGIN -c 'CREATE ROLE keycloak LOGIN' -c '\password keycloak' -c COMMIT
fi
if [[ ${1:-} != migrate ]]; then
  "${sql[@]}" -c 'CREATE SCHEMA IF NOT EXISTS keycloak AUTHORIZATION keycloak'
fi
