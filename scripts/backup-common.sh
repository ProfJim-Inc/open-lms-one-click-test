#!/usr/bin/env bash
# Shared by backup.sh and restore.sh. Keep Compose credentials in its env file.
set -euo pipefail
umask 077
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
BACKUP_DIR=${BACKUP_DIR:-"$root/backups"}
PGDATABASE=${PGDATABASE:-lms}
PGUSER=${PGUSER:-lms}
S3_BUCKET=${S3_BUCKET:-lms}
S3_ENDPOINT=${S3_ENDPOINT:-http://127.0.0.1:8333}
export AWS_DEFAULT_REGION=${AWS_DEFAULT_REGION:-us-east-1} AWS_PAGER=''

fail() { echo "ERROR: $*" >&2; exit 1; }
for tool in aws jq sha256sum; do
  command -v "$tool" >/dev/null || fail "$tool is required"
done

# Use the matching clients inside postgres:17 by default. Set PGHOST for native clients.
pg() {
  if [[ -n "${PGHOST:-}" ]]; then
    "$@"
  else
    docker compose -f "$root/deploy/compose/docker-compose.yml" \
      --env-file "${COMPOSE_ENV_FILE:-$root/.env}" exec -T postgres "$@"
  fi
}

# SeaweedFS in the development stack accepts anonymous requests.
s3=(aws --endpoint-url "$S3_ENDPOINT")
case "${S3_ANONYMOUS:-true}" in
  true) s3+=(--no-sign-request) ;;
  false) ;;
  *) fail "S3_ANONYMOUS must be true or false" ;;
esac

dump_sha256() { sha256sum < "$1" | cut -d' ' -f1; }
object_count() { find "$1" -type f -printf . | wc -c; }
# One sha256sum line per object, sorted by path, so restore can check every byte.
object_digests() { (cd "$1" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum); }

check_keycloak_dump() {
  local table
  for table in realm user_entity credential; do
    grep -q " TABLE DATA keycloak $table " <<< "$1" || fail "missing Keycloak $table data in dump"
  done
}
