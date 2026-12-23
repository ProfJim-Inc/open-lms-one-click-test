#!/usr/bin/env bash
# Exercise the production scripts on a disposable clean install, including API migrations.
set +x
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077

fail() { echo "FAIL: $*" >&2; exit 1; }
docker compose version >/dev/null || fail "Docker Compose is required"
docker info >/dev/null || fail "Docker daemon is unavailable"
for tool in python3 aws jq openssl sha256sum; do
  command -v "$tool" >/dev/null || fail "$tool is required"
done

# Never inherit an operator's database, bucket, Compose project or credentials.
unset KEYCLOAK_DB KEYCLOAK_IMAGE KEYCLOAK_DB_PASSWORD KC_HOSTNAME KC_PROXY_HEADERS LMS_WEB_URL
unset PGHOST POSTGRES_PASSWORD KEYCLOAK_ADMIN_PASSWORD BOOTSTRAP_ADMIN_EMAIL
unset OTEL_EXPORTER_OTLP_ENDPOINT AI_ENABLED AI_BASE_URL LOG_LEVEL
export PGUSER=lms PGDATABASE=lms S3_BUCKET=lms S3_ANONYMOUS=true
export AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=''
work=$(mktemp -d)
export BACKUP_DIR="$work/backups" COMPOSE_ENV_FILE="$work/.env"
project="open-lms-restore-$(openssl rand -hex 6)"
export COMPOSE_PROJECT_NAME="$project"
compose=(docker compose -p "$project" --env-file "$COMPOSE_ENV_FILE"
  -f deploy/compose/docker-compose.yml -f "$work/ports.yml")

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then "${compose[@]}" ps -a || true; fi
  "${compose[@]}" down -v --rmi local --remove-orphans || status=1
  rm -rf -- "$work"
  exit "$status"
}
trap cleanup EXIT

export KEYCLOAK_ADMIN_PASSWORD TEST_KEYCLOAK_URL
KEYCLOAK_ADMIN_PASSWORD=$(openssl rand -hex 16)
{
  echo 'KEYCLOAK_DB=postgres'
  printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 16)"
  printf 'KEYCLOAK_ADMIN_PASSWORD=%s\n' "$KEYCLOAK_ADMIN_PASSWORD"
  printf 'KEYCLOAK_DB_PASSWORD=%s\n' "$(openssl rand -hex 16)"
} > "$COMPOSE_ENV_FILE"
# A developer's stack may already own the default ports.
cat > "$work/ports.yml" <<'YAML'
services:
  postgres: { ports: !reset [] }
  valkey: { ports: !reset [] }
  storage: { ports: !override ['127.0.0.1::8333'] }
  keycloak: { ports: !override ['127.0.0.1::8080'] }
  api: { ports: !reset [] }
  web: { ports: !reset [] }
YAML
# Exercise provisioning against a pg volume initialized on a previous start.
"${compose[@]}" up -d --wait postgres
"${compose[@]}" up -d --build --wait --wait-timeout 600
S3_ENDPOINT="http://$("${compose[@]}" port storage 8333)"
export S3_ENDPOINT
TEST_KEYCLOAK_URL="http://$("${compose[@]}" port keycloak 8080)"
account() { python3 scripts/__tests__/upgrade-sign-in.py "$1" "$work/account.json"; }
account create
sql() { "${compose[@]}" exec -T postgres psql -X -U lms -d lms -v ON_ERROR_STOP=1 -qAtc "$1"; }
s3=(aws --no-sign-request --endpoint-url "$S3_ENDPOINT" s3api)
bucket_count() {
  "${s3[@]}" list-objects-v2 --bucket lms --query 'Contents[].Key' --output json | jq length
}

echo "== Seed an organisation and an object"
id=$(sql "INSERT INTO organisations (name) VALUES ('Restore test') RETURNING id")
[[ -n "$id" ]] || fail "missing organisation id"
key="courses/$id/lesson.bin"
printf 'lesson\0%s\n' "$id" > "$work/original"
# The API makes the bucket soon after it starts.
"${s3[@]}" wait bucket-exists --bucket lms
"${s3[@]}" put-object --bucket lms --key "$key" --body "$work/original" >/dev/null

echo "== Back up, then remove all three fixtures"
backup=$(scripts/backup.sh)
jq -e '.object_count == 1 and .keycloak == true' "$backup/manifest.json" >/dev/null || fail "unexpected object count"
account delete
"${compose[@]}" stop api keycloak
sql "DELETE FROM organisations WHERE id = '$id'; CREATE TABLE after_backup (id int)"
"${s3[@]}" delete-object --bucket lms --key "$key"
row="SELECT name FROM organisations WHERE id = '$id'"
deleted=$(sql "$row")
[[ -z "$deleted" ]] || fail "organisation was not deleted"
[[ "$(bucket_count)" == 0 ]] || fail "object was not deleted"

echo "== Refuse unconfirmed and corrupt restores"
if scripts/restore.sh "$backup"; then fail "restore ran without --yes"; fi
cp "$backup/database.dump" "$work/original.dump"
# Trailing bytes leave the archive readable. Only an integrity check should reject it.
printf 'corrupt' >> "$backup/database.dump"
if scripts/restore.sh --yes "$backup"; then fail "restore accepted a corrupt dump"; fi
mv "$work/original.dump" "$backup/database.dump"
# Same size and count, different bytes: only the per-object digests can catch it.
saved="$backup/objects/$key"
cp "$saved" "$work/original.object"
printf 'LESSON' | dd of="$saved" bs=1 conv=notrunc status=none
if scripts/restore.sh --yes "$backup"; then fail "restore accepted a damaged object"; fi
mv "$work/original.object" "$saved"
[[ "$(sql "SELECT to_regclass('after_backup')")" == after_backup ]] || fail "database changed"
[[ "$(bucket_count)" == 0 ]] || fail "refused restore changed the bucket"

echo "== Restore and compare the row and exact object bytes"
scripts/restore.sh --yes "$backup"
[[ "$(sql "$row")" == 'Restore test' ]] || fail "organisation did not round-trip"
leftover=$(sql "SELECT to_regclass('after_backup')")
[[ -z "$leftover" ]] || fail "database was not recreated"
"${s3[@]}" get-object --bucket lms --key "$key" "$work/restored" >/dev/null
cmp "$work/original" "$work/restored" || fail "object bytes differ"
"${compose[@]}" up -d --wait --wait-timeout 600 keycloak
TEST_KEYCLOAK_URL="http://$("${compose[@]}" port keycloak 8080)"
account check
echo "Backup and restore test passed."
