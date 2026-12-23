#!/usr/bin/env bash
# Upgrade Keycloak and the Compose apps without rebuilding from the checkout.
set +x
set -euo pipefail
umask 077

fail() { echo "ERROR: $*" >&2; exit 1; }
usage() { fail "Usage: scripts/upgrade.sh [--force] <version> (tag or sha256 digest), or scripts/upgrade.sh --keycloak-only"; }
keycloak_only=false
if [[ $# == 1 && $1 == --keycloak-only ]]; then
  keycloak_only=true
else
  force=false
  if [[ $# == 2 && $1 == --force ]]; then
    force=true
    shift
  elif [[ $# == 2 && $2 == --force ]]; then
    force=true
    set -- "$1"
  fi
  [[ $# == 1 ]] || usage
  version=$1
  digest='^sha256:[0-9a-f]{64}$'
  if [[ $version =~ $digest ]]; then
    [[ ${LMS_WEB_DIGEST:-} =~ $digest ]] || fail "Set LMS_WEB_DIGEST to the matching web image digest"
    api_suffix="@$version"
    web_suffix="@$LMS_WEB_DIGEST"
  elif [[ $version =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]]; then
    api_suffix=":$version"
    web_suffix=":$version"
  else
    usage
  fi
  # Our releases by default. A prefix that ends in - continues the image name: open-lms-api.
  LMS_IMAGE_PREFIX=${LMS_IMAGE_PREFIX-ghcr.io/profjim-inc/open-lms-}
  [[ $LMS_IMAGE_PREFIX =~ ^[a-z0-9][a-z0-9.-]*(:[0-9]+)?(/[a-z0-9][a-z0-9._-]*)*$ ]] ||
    fail "Set LMS_IMAGE_PREFIX to the registry and namespace containing api and web"
  [[ $LMS_IMAGE_PREFIX == *- ]] || LMS_IMAGE_PREFIX+=/
fi
command -v jq >/dev/null || fail "jq is required"

root=$(cd "$(dirname "$0")/.." && pwd)
env_file=${COMPOSE_ENV_FILE:-"$root/.env"}
# The saved restore script must work from any directory.
[[ $env_file == /* ]] || env_file=$PWD/$env_file
export COMPOSE_ENV_FILE=$env_file
installed="$env_file.installed"
compose=(docker compose -f "$root/deploy/compose/docker-compose.yml" --env-file "$env_file")
images=("${compose[@]}" -f "$root/deploy/compose/images.yml")
# Shell variables take precedence over --env-file. Only deploy the pins written below.
unset LMS_VERSION LMS_API_IMAGE LMS_WEB_IMAGE

# Quote paths and image references for Bash, including spaces in backup directories.
print_command() {
  printf '  %q' "$1"
  shift
  printf ' %q' "$@"
  printf '\n'
}

# Only this process and its children (including backup.sh) may bypass the Compose guard.
export KEYCLOAK_DB=postgres
marker="$env_file.keycloak-pending"
show_restore() {
  echo "Restore Keycloak from $1 with the saved image ID before retrying:"
  print_command bash "${1%/*}/restore-keycloak.sh"
}
if [[ -L $marker ]]; then
  echo "ERROR: Interrupted Keycloak upgrade. Do not start the replacement." >&2
  show_restore "$(readlink -- "$marker")" >&2
  exit 1
fi
[[ ! -e $marker ]] || fail "Unexpected file at $marker. Check the last Keycloak backup."
[[ -f $env_file && -r $env_file ]] || fail "Expected a readable env file at $env_file"

# Never source the env file. Refuse ambiguous settings instead of adding a second assignment.
check_setting() {
  local key="^[[:space:]]*(export[[:space:]]+)?$1[[:space:]]*"
  local value="($2|'$2'|\"$2\")"
  grep -Eq "$key(=|:|$)" "$env_file" || return 1
  if [[ $(grep -Ec "$key(=|:|$)" "$env_file") != 1 ]] ||
    ! grep -Eq "$key=[[:space:]]*$value([[:space:]]+#.*)?[[:space:]]*$" "$env_file"; then
    fail "Expected a single $1=$2 in $env_file"
  fi
}
write_env=false
if ! check_setting KEYCLOAK_DB postgres; then
  write_env=true
  check_setting KEYCLOAK_DATA keycloak-data || true
  [[ ! -L $env_file ]] || fail "Env file is a symlink. Set COMPOSE_ENV_FILE to the real file."
  if [[ ! -w $env_file ]] || (( (8#$(stat -c %a -- "$env_file") & 0222) == 0 )); then
    fail "Expected a writable env file at $env_file"
  fi
fi

check_stack() {
  local deadline=$((SECONDS + ${1:-0})) health
  # The HTTPS proxy is optional and stays as it is.
  # Compose emits one JSON object per container. An empty or incomplete list must fail too.
  while true; do
    health=$("${compose[@]}" ps --format json | jq -sr '
      flatten | map(select(.Service != "proxy")) |
      if (map(.Service) | sort) != ["api","keycloak","postgres","storage","valkey","web"]
        then "incomplete"
      elif any(.[]; .State != "running" or (.Health != "healthy" and .Health != "starting"))
        then "unhealthy"
      elif any(.[]; .Health == "starting") then "starting"
      else "healthy" end')
    [[ $health == healthy ]] && return 0
    if [[ $health != starting || $SECONDS -ge $deadline ]]; then
      echo "Compose stack is $health. Expected all six services to be running and healthy." >&2
      if [[ $# == 0 ]]; then
        echo "If stopped, start the existing containers only. Never use up. Wait for health and retry." >&2
        print_command KEYCLOAK_DB=postgres "${compose[@]}" start >&2
      fi
      exit 1
    fi
    sleep 2
  done
}
check_stack

# Keep the running image IDs too. Pulling a mutable tag can move it even if startup then fails.
current_image() {
  local id
  id=$("${compose[@]}" ps -q "$1")
  docker inspect --format '{{.Config.Image}} {{.Image}}' "$id"
}
if ! $keycloak_only; then
  api=$(current_image api)
  web=$(current_image web)
  read -r old_api api_id <<< "$api"
  read -r old_web web_id <<< "$web"
  if [[ -e $installed ]]; then
    [[ -f $installed ]] || fail "Expected a version file at $installed"
    previous=$(sed -n 's/^LMS_VERSION=//p' "$installed")
    [[ -n $previous ]] || fail "Missing LMS_VERSION in $installed"
  else
    # First upgrade of an existing tag, digest or the README's untagged local build.
    case ${old_api##*/} in
      *@*) previous=${old_api##*@} ;;
      *:*) previous=${old_api##*:} ;;
      *) previous=dev ;;
    esac
  fi

  # Compare numeric releases component by component. A prerelease sorts before the final
  # release, with numeric identifiers before text. Other tags and digests have no ordering.
  if ! $force; then
    order=$(jq -nr --arg old "$previous" --arg new "$version" '
      def release:
        [capture("^v?(?<core>[0-9]+(\\.[0-9]+)*)(-(?<pre>.+))?$") |
          [(.core | split(".") | map(tonumber)), (.pre == null),
           ((.pre // "") | split(".") | map(if test("^[0-9]+$") then tonumber else . end))]][0];
      ($old | release) as $a | ($new | release) as $b |
      if $old == $new or ($a and $a == $b) then "same version"
      elif $a and $b and $b < $a then "downgrade" else "ok" end')
    [[ $order == ok ]] || fail "Refusing $order ($previous to $version). Use --force to override."
  fi
fi

keycloak_info() {
  docker inspect --format \
    '{{.Image}} {{range .Config.Env}}{{if eq . "KC_DB=postgres"}}postgres{{end}}{{end}}' "$1"
}
keycloak_id=$("${compose[@]}" ps -q keycloak)
current=$(keycloak_info "$keycloak_id")
read -r old_keycloak old_db <<< "$current"
[[ -n $old_keycloak ]] || fail "Cannot identify the running Keycloak image"
# Use --no-deps even during creation. Recreating Postgres would interrupt the running API.
create_keycloak=(up --no-start --no-deps --no-build --pull never --force-recreate keycloak)
start_keycloak=(up -d --no-deps --no-recreate --pull never --wait --wait-timeout 600 keycloak)

print_environment() {
  print_command export "COMPOSE_ENV_FILE=$env_file" KEYCLOAK_DB=postgres
  if [[ -n ${COMPOSE_PROJECT_NAME:-} ]]; then
    print_command export "COMPOSE_PROJECT_NAME=$COMPOSE_PROJECT_NAME"
  fi
}

# Keep the commands with the archive so they also survive a power cut.
write_restore() {
  echo 'set -euo pipefail'
  print_environment
  print_command export "KEYCLOAK_IMAGE=$old_keycloak"
  local restore=("${compose[@]}")
  printf '  cd %q\n' "$backup"
  print_command sha256sum --check --status keycloak.sha256
  if [[ $old_db != postgres ]]; then
    # Restore a fresh writable layer. Never write to the original volume.
    restore+=(-f "$backup/h2.yml")
    printf '  if grep -qx KEYCLOAK_DB=postgres %q; then\n' "$env_file"
    printf '    [[ ! -L %q ]]\n' "$env_file"
    print_command sed -i '/^KEYCLOAK_DB=postgres$/d' "$env_file"
    print_command sync -f "$env_file"
    echo '  fi'
  fi
  print_command "${restore[@]}" stop keycloak
  if [[ $old_db == postgres ]]; then
    # Restore just Keycloak in one transaction. Never print COPY errors with account data.
    # Keep the replaced schema: this script may run long after the upgrade that wrote it.
    printf '%s < keycloak.sql >/dev/null 2>&1\n' "$(print_command "${compose[@]}" exec -T postgres \
      psql -X -w -U lms -d lms -v ON_ERROR_STOP=1 -1 -c "DO \$\$ BEGIN
      IF to_regnamespace('keycloak') IS NOT NULL THEN
        EXECUTE format('ALTER SCHEMA keycloak RENAME TO %I',
          'keycloak_replaced_' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
      END IF;
    END \$\$" -f -)"
  else
    # Only set aside the schema published by this migration. A failed publish or
    # a full database restore may have left no such schema.
    print_command "${sql[@]}" "DO \$\$ BEGIN
      IF obj_description(to_regnamespace('keycloak'), 'pg_namespace') = '$schema' THEN
        ALTER SCHEMA keycloak RENAME TO $schema;
      END IF;
    END \$\$"
  fi
  print_command "${restore[@]}" "${create_keycloak[@]}"
  if [[ $old_db != postgres ]]; then
    printf "  keycloak_id=\$("
    printf '%q ' "${restore[@]}"
    printf 'ps -aq keycloak)\n'
    printf "  docker cp -a - \"\${keycloak_id:?}:/opt/keycloak/data\" < %q\n" "$archive"
  fi
  print_command "${restore[@]}" "${start_keycloak[@]}"
  printf '  if [[ %q -ef %q ]]; then rm -- %q; fi\n' "$marker" "$archive" "$marker"
}

# Running upgrade.sh again would require a healthy stack and back up a half-migrated database.
recovery() {
  if [[ -n $stopped_keycloak ]]; then
    echo "Keycloak upgrade failed. API and web are unchanged."
    if $publishing && [[ -L $marker ]]; then
      echo "Recovery uses KEYCLOAK_DB=postgres and KEYCLOAK_IMAGE=$old_keycloak."
      show_restore "$archive"
    else
      if [[ -s ${archive:-} ]]; then echo "Keycloak backup: $archive"; fi
      echo "Restart the original container with:"
      print_command docker start "$stopped_keycloak"
      if [[ -L $marker && $marker -ef $archive ]]; then print_command rm -- "$marker"; fi
    fi
    return
  fi
  if $keycloak_only; then
    echo "Keycloak was not stopped. API and web are unchanged."
    return
  fi
  echo "Upgrade failed. To restore the backup and roll back to $previous, run:"
  # Do not leave the Compose guard disabled in the operator's shell.
  echo '  ('
  echo '  set -e'
  print_environment
  print_command "${compose[@]}" stop web api keycloak
  local restore=("$root/scripts/restore.sh" --yes)
  # This backup has no accounts. The next command brings them back from H2.
  if [[ $old_db != postgres ]]; then restore+=(--delete-accounts); fi
  print_command "${restore[@]}" "$backup"
  if [[ -s $backup/restore-keycloak.sh ]]; then
    print_command bash "$backup/restore-keycloak.sh"
  else
    print_command docker start "$keycloak_id"
  fi
  if [[ $old_api != *@* ]]; then print_command docker image tag "$api_id" "$old_api"; fi
  if [[ $old_web != *@* ]]; then print_command docker image tag "$web_id" "$old_web"; fi
  print_command env "LMS_VERSION=$previous" "LMS_API_IMAGE=$old_api" "LMS_WEB_IMAGE=$old_web" \
    "${images[@]}" up -d --no-deps --no-build --pull never --force-recreate --wait --wait-timeout 600 api web
  echo '  )'
}

pending=''
env_tmp=''
backup=''
stopped_keycloak=''
scratch=''
exporter=''
staging=''
publishing=false
sql=("${compose[@]}" exec -T postgres psql -X -w -U lms -d lms -v ON_ERROR_STOP=1 -qAtc)
cleanup() {
  status=$?
  if [[ -n $exporter ]]; then docker rm -f "$exporter" >/dev/null || echo "Remove exporter $exporter" >&2; fi
  if [[ -n $scratch ]]; then docker volume rm "$scratch" >/dev/null || echo "Remove temporary volume $scratch" >&2; fi
  if [[ -n $staging ]]; then
    "${sql[@]}" "DROP SCHEMA IF EXISTS $staging CASCADE" >/dev/null 2>&1 ||
      echo "Check temporary schema $staging" >&2
  fi
  if [[ $status != 0 && -n $backup ]]; then recovery >&2; fi
  rm -f -- "$pending" "$env_tmp"
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
if $write_env; then
  env_tmp=$(mktemp "$env_file.XXXXXXXX") || fail "Cannot create a file beside $env_file"
  # Check permissions before downtime. Leave the temporary file empty until Keycloak is ready.
  env_stamp=$(stat -c '%d:%i:%z' -- "$env_file")
  cp --attributes-only --preserve=mode,ownership -- "$env_file" "$env_tmp" ||
    fail "Cannot preserve env file permissions"
fi
if ! $keycloak_only; then
  pending=$(mktemp "$installed.XXXXXXXX")
  printf 'LMS_VERSION=%s\nLMS_API_IMAGE=%sapi%s\nLMS_WEB_IMAGE=%sweb%s\n' \
    "$version" "$LMS_IMAGE_PREFIX" "$api_suffix" "$LMS_IMAGE_PREFIX" "$web_suffix" > "$pending"
fi

backup=$("$root/scripts/backup.sh")
backup=$(realpath -- "$backup")
printf 'Backup: %s\n' "$backup"
if [[ $old_db == postgres ]] && ! jq -e '.keycloak == true' "$backup/manifest.json" >/dev/null; then
  backup=''
  fail "Backup is missing the running Keycloak database"
fi
if $keycloak_only; then
  "${compose[@]}" pull keycloak
else
  target=("${images[@]}" --env-file "$pending")
  "${target[@]}" pull api web keycloak
fi

keycloak_image=$("${compose[@]}" config --format json | jq -er '.services.keycloak.image')
wanted=$(docker image inspect --format '{{.Id}}' "$keycloak_image")
if [[ $old_db != postgres ]] && ! "${compose[@]}" run --rm -T --no-deps keycloak-db migrate; then
  backup=''
  fail "Keycloak database preflight failed. The old services are still running."
fi

stopped_keycloak=$keycloak_id
"${compose[@]}" stop keycloak
if [[ $old_db == postgres ]]; then
  # A separate schema dump lets us roll back Keycloak without touching the LMS.
  archive="$backup/keycloak.sql"
  "${compose[@]}" exec -T postgres pg_dump -w -U lms -d lms -n keycloak > "$archive"
  [[ -s $archive ]] || fail "Empty Keycloak schema dump"
else
  archive="$backup/keycloak-h2.tar"
  # Only a stopped H2 database is safe to copy. Keep the original until the archive checks out.
  docker cp "$keycloak_id:/opt/keycloak/data/h2" - > "$archive.partial"
  if [[ ! -s $archive.partial ]] ||
    ! bytes=$(tar -xOf "$archive.partial" h2/keycloakdb.mv.db | wc -c) || (( bytes == 0 )); then
    fail "Missing or incomplete Keycloak H2 database"
  fi
  mv -- "$archive.partial" "$archive"
  printf 'Keycloak backup: %s\n' "$archive"
  schema="kc_import_${RANDOM}_${RANDOM}_${RANDOM}"
  cat > "$backup/h2.yml" <<'YAML'
services:
  keycloak:
    command: start-dev --import-realm
    environment: !override
      KC_HEALTH_ENABLED: 'true'
      KC_ADMIN_CONSOLE: 'on'
      KC_HOSTNAME: ${KC_HOSTNAME:-http://localhost:8080}
YAML
fi
(cd "$backup" && sha256sum "${archive##*/}" > keycloak.sha256)
write_restore > "$backup/restore-keycloak.sh"
# Persist the recovery path before publishing a schema or replacing a container.
sync -f "$backup"
ln -sT -- "$archive" "$marker"
sync -f "${marker%/*}"

if [[ $old_db != postgres ]]; then
  # Export a copy with the exact source image. No network, live H2 mount or
  # bootstrap account. The temporary volume also holds the private JSON files.
  # Groups travel as paths. Without this, "Region/Trainers" can become Trainers inside Region.
  escape_slashes=KC_SPI_GROUP__JPA__ESCAPE_SLASHES_IN_GROUP_PATH=true
  scratch=$(docker volume create)
  exporter=$(docker create --network none --entrypoint /opt/keycloak/bin/kc.sh \
    -e KC_DB=dev-file -e "$escape_slashes" -v "$scratch:/opt/keycloak/data" "$old_keycloak" \
    export --dir /opt/keycloak/data/export --users different_files)
  docker cp -a - "${exporter:?}:/opt/keycloak/data" < "$archive"
  # These logs stay in the private backup directory, and only after a failure.
  docker start -a "$exporter" >"$backup/keycloak-export.log" 2>&1 ||
    fail "Keycloak H2 export failed. See $backup/keycloak-export.log"
  rm -- "$backup/keycloak-export.log"

  # Compare every realm, local user ID, group, password hash and OTP secret before
  # publishing. Keep sensitive values out of logs, arguments and shell variables.
  expected=$(docker cp "$exporter:/opt/keycloak/data/export/." - | tar -xOf - |
    jq -cS '
      (if .id then ["realm", .id, .realm] else empty end),
      (.realm as $realm | .users[]? | .id as $id | ["user", $realm, $id],
        (.groups[]? as $path | ["group", $id, $path]),
        (.credentials[]? | select(.type == "password" or .type == "otp") |
          [.type, $id, (.secretData | fromjson)]))' 2>/dev/null |
    LC_ALL=C sort -u | sha256sum) || fail "Cannot read Keycloak export"

  # Import only into a schema created by this run. RENAME cannot replace an
  # existing schema, even if another installer created one during the export.
  "${sql[@]}" "CREATE SCHEMA $schema AUTHORIZATION keycloak"
  staging=$schema
  # kc.sh rejects a blank KC_PROXY_HEADERS, which Compose passes when it is not set.
  # It also replaces ${name:default} in the files unless told not to, for example in SAML mappers.
  "${compose[@]}" run --rm -T --no-deps -v "$scratch:/migration:ro" -e KC_DB_SCHEMA="$staging" -e "$escape_slashes" \
    --entrypoint /usr/bin/env keycloak \
    -u KC_PROXY_HEADERS -u KC_BOOTSTRAP_ADMIN_PASSWORD -u KC_BOOTSTRAP_ADMIN_USERNAME \
    /opt/keycloak/bin/kc.sh -Dkeycloak.migration.replace-placeholders=false import --dir /migration/export --override=false \
    >"$backup/keycloak-import.log" 2>&1 ||
    fail "Keycloak Postgres import failed. See $backup/keycloak-import.log"
  rm -- "$backup/keycloak-import.log"
  actual=$("${sql[@]}" "
    WITH RECURSIVE paths AS (
      SELECT id, '/' || replace(name, '/', '~/') AS path
        FROM $staging.keycloak_group WHERE parent_group = ' ' AND type = 0
      UNION ALL SELECT g.id, p.path || '/' || replace(g.name, '/', '~/')
        FROM $staging.keycloak_group g JOIN paths p ON g.parent_group = p.id)
    SELECT json_build_array('realm', id, name) FROM $staging.realm
    UNION ALL SELECT json_build_array('user', r.name, u.id)
      FROM $staging.user_entity u JOIN $staging.realm r ON u.realm_id = r.id
    UNION ALL SELECT json_build_array('group', m.user_id, p.path)
      FROM $staging.user_group_membership m JOIN paths p ON m.group_id = p.id
    UNION ALL SELECT json_build_array(type, user_id, secret_data::json)
      FROM $staging.credential WHERE type IN ('password','otp')" 2>/dev/null |
    jq -cS . 2>/dev/null | LC_ALL=C sort -u | sha256sum) || fail "Cannot verify Keycloak import"
  [[ $actual == "$expected" ]] || fail "Keycloak realms, user IDs, groups or credentials differ"
  publishing=true
  "${sql[@]}" "
    BEGIN;
    DO \$\$ BEGIN
      IF (SELECT count(*) FROM $staging.realm WHERE name IN ('master','lms')) <> 2 THEN
        RAISE EXCEPTION 'Missing master or lms realm';
      END IF;
    END \$\$;
    COMMENT ON SCHEMA $staging IS '$staging';
    ALTER SCHEMA $staging RENAME TO keycloak;
    COMMIT"
  staging=''
fi
publishing=true
"${compose[@]}" "${create_keycloak[@]}"
keycloak_id=$("${compose[@]}" ps -aq keycloak)
replacement=$(keycloak_info "${keycloak_id:?}")
read -r new_image new_db <<< "$replacement"
[[ $new_image == "$wanted" && $new_db == postgres ]] ||
  fail "The new Keycloak container must use the pulled image and Postgres"
"${compose[@]}" "${start_keycloak[@]}"
if $write_env; then
  if [[ -L $env_file || $(stat -c '%d:%i:%z' -- "$env_file") != "$env_stamp" ]]; then
    fail "Env file changed during upgrade"
  fi
  sed -E '/^[[:space:]]*(export[[:space:]]+)?KEYCLOAK_DATA[[:space:]]*=/d' "$env_file" > "$env_tmp"
  if [[ -s $env_tmp && -n $(tail -c 1 -- "$env_tmp") ]]; then printf '\n' >> "$env_tmp"; fi
  printf 'KEYCLOAK_DB=postgres\n' >> "$env_tmp"
  sync "$env_tmp"
  mv -fT -- "$env_tmp" "$env_file"
  sync -f "$env_file"
fi
rm -- "$marker"
stopped_keycloak=''
if $keycloak_only; then
  echo "Keycloak is healthy. To build and start the apps, run:"
  print_command "${compose[@]}" up --build
  exit 0
fi

# MIGRATE_ON_START runs the new API's migrations before it listens on /ready.
# Recreate only the apps, and never start the new web image if the API failed.
for service in api web; do
  "${target[@]}" up -d --no-deps --no-build --pull never --force-recreate --wait --wait-timeout 600 "$service"
done
check_stack 600
mv -fT -- "$pending" "$installed"
printf 'Installed %s (previously %s)\n' "$version" "$previous"
