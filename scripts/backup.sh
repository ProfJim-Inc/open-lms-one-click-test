#!/usr/bin/env bash
# Print only the completed backup path on stdout, so callers can capture it.
set -euo pipefail
# shellcheck source=scripts/backup-common.sh
source "$(dirname "$0")/backup-common.sh"

mkdir -p -- "$BACKUP_DIR"
timestamp=$(date -u +%Y%m%dT%H%M%SZ)
stage=$(mktemp -d "$BACKUP_DIR/.partial.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
mkdir "$stage/objects"

echo "Backing up PostgreSQL..." >&2
pg pg_dump --no-password -U "$PGUSER" -d "$PGDATABASE" --format=custom > "$stage/database.dump"
[[ -s "$stage/database.dump" ]] || fail "pg_dump returned an empty archive"
checksum=$(dump_sha256 "$stage/database.dump")
# The full database dump includes the Keycloak schema. Older H2 installs have none.
toc=$(pg pg_restore --list < "$stage/database.dump")
keycloak=false
if grep -q ' SCHEMA - keycloak ' <<< "$toc"; then
  check_keycloak_dump "$toc"
  keycloak=true
fi

echo "Copying S3 objects..." >&2
# Reject keys that cannot round-trip as paths, and check that every object was copied.
expected=$("${s3[@]}" s3api list-objects-v2 --bucket "$S3_BUCKET" --query 'Contents[].Key' --output json |
  jq '(. // []) | if any(.[]; test("(^|/)([.]{0,2})(/|$)")) then
        error("S3 key cannot be stored as a relative file path")
      else length end')
"${s3[@]}" s3 cp "s3://$S3_BUCKET/" "$stage/objects/" --recursive --only-show-errors
count=$(object_count "$stage/objects")
[[ "$count" == "$expected" ]] || fail "expected $expected objects, copied $count"
object_digests "$stage/objects" > "$stage/objects.sha256"
objects_sha256=$(dump_sha256 "$stage/objects.sha256")

jq -n --arg timestamp "$timestamp" --arg db_sha256 "$checksum" --argjson object_count "$count" \
  --arg objects_sha256 "$objects_sha256" --argjson keycloak "$keycloak" \
  '{timestamp: $timestamp, keycloak: $keycloak, db_sha256: $db_sha256, object_count: $object_count,
    objects_sha256: $objects_sha256}' > "$stage/manifest.json"
# Only publish a complete backup. A random suffix keeps simultaneous runs distinct.
backup="$BACKUP_DIR/$timestamp-${stage##*.}"
mv -- "$stage" "$backup"
trap - EXIT
printf '%s\n' "$backup"
