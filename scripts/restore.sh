#!/usr/bin/env bash
# Restore the named database and overwrite saved object keys. Other keys are left alone.
set -euo pipefail
yes=false delete_accounts=false backup='' valid=true
for arg in "$@"; do
  case "$arg" in
    --yes) yes=true ;;
    --delete-accounts) delete_accounts=true ;;
    -*) valid=false ;;
    *) if [[ -z $backup ]]; then backup=$arg; else valid=false; fi ;;
  esac
done
if ! $yes || ! $valid || [[ -z $backup ]]; then
  echo "Restore replaces the database. Usage: scripts/restore.sh --yes [--delete-accounts] <backup-folder>" >&2
  exit 1
fi
# shellcheck source=scripts/backup-common.sh
source "$(dirname "$0")/backup-common.sh"
[[ "$backup" == */* ]] || backup="$BACKUP_DIR/$backup"
manifest="$backup/manifest.json"
dump="$backup/database.dump"
objects="$backup/objects"
[[ -f "$manifest" && -s "$dump" && -d "$objects" ]] || fail "incomplete backup folder"

checksum=$(jq -er '.db_sha256 | strings' "$manifest") || fail "invalid manifest checksum"
actual=$(dump_sha256 "$dump")
[[ "$actual" == "$checksum" ]] || fail "database dump SHA-256 mismatch"
expected=$(jq -er '.object_count | numbers' "$manifest") || fail "invalid manifest object count"
count=$(object_count "$objects")
[[ "$count" == "$expected" ]] || fail "expected $expected objects, found $count"
# Check every object's path and bytes before anything is replaced.
digests="$backup/objects.sha256"
[[ -f "$digests" ]] || fail "missing object digest list"
listed=$(jq -er '.objects_sha256 | strings' "$manifest") || fail "invalid manifest object digest"
[[ "$(dump_sha256 "$digests")" == "$listed" ]] || fail "object digest list SHA-256 mismatch"
[[ "$(object_digests "$objects")" == "$(cat -- "$digests")" ]] || fail "object paths or digests differ from the backup"

# --create drops the database named in the archive, regardless of the initial connection.
toc=$(pg pg_restore --list < "$dump")
if jq -e '.keycloak == true' "$manifest" >/dev/null || grep -q ' SCHEMA - keycloak ' <<< "$toc"; then
  check_keycloak_dump "$toc"
  has_accounts=true
else
  has_accounts=false
fi
database=$(sed -n 's/^; *dbname: //p' <<< "$toc")
[[ "$database" == "$PGDATABASE" ]] || fail "archive database does not match PGDATABASE"
case "$database" in
  postgres|template0|template1) fail "refusing to replace a PostgreSQL maintenance database" ;;
esac
# A backup from before Keycloak moved to Postgres has no accounts, and restoring it drops the
# live ones too. Ask the maintenance database first: on a new host this one may not exist yet.
if ! $has_accounts && ! $delete_accounts; then
  query() { pg psql -X --no-password -U "$PGUSER" -v ON_ERROR_STOP=1 -v target="$database" -qAt -d "$1"; }
  found=$(query postgres <<< "SELECT count(*) FROM pg_database WHERE datname = :'target'")
  if [[ $found != 0 ]]; then
    found=$(query "$database" <<< \
      "SELECT count(*) FROM pg_tables WHERE schemaname = 'keycloak' AND tablename = 'user_entity'")
  fi
  [[ $found == 0 ]] || fail "This backup has no sign-in accounts, so restoring it would delete every \
account in this database. Nothing was changed. Use a newer backup. See docs/backup.md before adding --delete-accounts."
fi
"${s3[@]}" s3api head-bucket --bucket "$S3_BUCKET" >/dev/null

# DROP DATABASE cannot run while API or Keycloak sessions are open.
echo "Recreating the database..." >&2
pg psql -X --no-password -U "$PGUSER" -d postgres -v ON_ERROR_STOP=1 -v target="$database" \
  >/dev/null <<'SQL'
SELECT pg_terminate_backend(pid, 5000) FROM pg_stat_activity
WHERE datname = :'target' AND backend_type = 'client backend';
SQL
pg pg_restore --no-password -U "$PGUSER" -d postgres --create --clean --if-exists \
  --exit-on-error < "$dump"
echo "Re-uploading $count objects..." >&2
"${s3[@]}" s3 cp "$objects/" "s3://$S3_BUCKET/" --recursive --no-follow-symlinks --only-show-errors
echo "Restore complete."
