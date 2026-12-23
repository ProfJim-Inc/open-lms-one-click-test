#!/bin/bash
# Starts Keycloak on one-click platforms and in Compose.
# - DATABASE_URL=postgres[ql]://user:password@host:port/database[?options] becomes the KC_DB_*
#   settings. Options such as sslmode are kept: pgJDBC reads the same names.
# - The public URL comes from KC_HOSTNAME, or from RENDER_EXTERNAL_URL on Render, so tokens
#   carry the public issuer while other services still reach Keycloak on the private network.
# - The admin console is off unless KC_ADMIN_CONSOLE=on. Turn it on only while setting up.
# - KC_WAIT_FOR=host:port waits for that service first (the API creates Keycloak's schema).
# - The lms realm is imported on first start (skipped when it already exists).
# - LMS_WEB_URL, or else LMS_WEB_DEFAULT_URL from the platform, updates the lms-web client even
#   when the realm already exists.
# - Any LMS_*_SECONDS session length is applied on every start (docs/deploy.md).
# - SIGN_IN_ACCOUNTS_CLIENT_ID and SIGN_IN_ACCOUNTS_CLIENT_SECRET make the client that lets an
#   invite create sign-in accounts, and keep its secret as set (docs/deploy.md).
# - BOOTSTRAP_ADMIN_EMAIL with FIRST_ADMIN_PASSWORD makes the first admin's account once.
# - SMTP_HOST, SMTP_PORT and MAIL_FROM turn on "Forgot password?" for people who have a password
#   here. A start without them turns it off again (docs/deploy.md).
# - LMS_EMAIL_CODE=true emails people a sign-in code, where a mail server is set (docs/deploy.md).
set +x
set -euo pipefail
if [[ -n "${DATABASE_URL:-}" && -z "${KC_DB_URL:-}" ]]; then
  re='^postgres(ql)?://([^:]+):([^@]+)@([^:/]+)(:([0-9]+))?/([^?]+)(\?(.*))?$'
  if [[ ! "$DATABASE_URL" =~ $re ]]; then
    echo "DATABASE_URL is not a postgres URL" >&2
    exit 1
  fi
  export KC_DB=postgres
  export KC_DB_USERNAME="${BASH_REMATCH[2]}"
  pw="${BASH_REMATCH[3]}"
  KC_DB_PASSWORD="$(printf '%b' "${pw//%/\\x}")" # undo URL encoding
  export KC_DB_PASSWORD
  export KC_DB_URL="jdbc:postgresql://${BASH_REMATCH[4]}:${BASH_REMATCH[6]:-5432}/${BASH_REMATCH[7]}${BASH_REMATCH[9]:+?${BASH_REMATCH[9]}}"
fi
if [[ "${KC_HOSTNAME:-}" =~ ^[[:space:]]*$ ]]; then
  unset KC_HOSTNAME
  if [[ -n "${RENDER_EXTERNAL_URL:-}" ]]; then export KC_HOSTNAME="$RENDER_EXTERNAL_URL"; fi
fi
# Compose passes an empty value when this is not set, and Keycloak refuses to start with one.
if [[ "${KC_PROXY_HEADERS:-}" =~ ^[[:space:]]*$ ]]; then unset KC_PROXY_HEADERS; fi
# Development mode follows each request's host, so only production needs the public URL.
if [[ -z "${KC_HOSTNAME:-}" && "${1:-}" != start-dev ]]; then
  echo "Set KC_HOSTNAME to the public Keycloak URL (Render supplies RENDER_EXTERNAL_URL)." >&2
  exit 1
fi
# Validate before import too: the realm template reads LMS_WEB_URL directly.
web_origin() {
  local value=${1,,}
  if [[ "$value" != *://* ]]; then value="https://$value"; fi
  local origin='^(https?)://([a-z0-9.-]+|\[[0-9a-f:]+\])(:([0-9]{1,5}))?$'
  [[ "$value" =~ $origin ]] || return 1
  local scheme=${BASH_REMATCH[1]} host=${BASH_REMATCH[2]} port=${BASH_REMATCH[4]}
  if [[ -n "$port" ]]; then
    port=$((10#$port))
    (( port > 0 && port <= 65535 )) || return 1
    # Browser origins omit the scheme's default port.
    if [[ "$scheme:$port" == http:80 || "$scheme:$port" == https:443 ]]; then port=; fi
  fi
  if [[ "$host" == \[* ]]; then
    local ip=${host:1:-1} group='[0-9a-f]{1,4}'
    local full="^($group:){7}$group$" short="^(($group:)*$group)?::($group(:$group)*)?$"
    local -a groups
    read -ra groups <<< "${ip//:/ }"
    [[ "$ip" =~ $full || ( "$ip" =~ $short && ${#groups[@]} -lt 8 ) ]] || return 1
  elif [[ "$host" =~ ^[0-9.]+$ ]]; then
    local octet='(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])'
    local ipv4="^($octet\.){3}$octet$"
    [[ "$host" =~ $ipv4 ]] || return 1
  else
    local label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
    local hostname="^$label(\.$label)*$"
    [[ ${#host} -le 253 && "$host" =~ $hostname && ! ${host##*.} =~ ^[0-9]+$ ]] || return 1
  fi
  printf '%s://%s%s' "$scheme" "$host" "${port:+:$port}"
}
export LMS_WEB_URL="${LMS_WEB_URL:-${LMS_WEB_DEFAULT_URL:-}}"
if [[ -z "$LMS_WEB_URL" ]]; then
  unset LMS_WEB_URL
elif ! LMS_WEB_URL=$(web_origin "${LMS_WEB_URL%/}"); then # browsers copy a trailing slash
  echo 'Ignoring LMS_WEB_URL: expected an http(s) origin without credentials, path, query or fragment.' >&2
  unset LMS_WEB_URL
fi
# A dynamic backchannel needs a full URL; a bare host name keeps Keycloak's default.
if [[ -z "${KC_HOSTNAME_BACKCHANNEL_DYNAMIC:-}" && "${KC_HOSTNAME:-}" =~ ^https?:// ]]; then
  export KC_HOSTNAME_BACKCHANNEL_DYNAMIC=true
fi
if [[ "${KC_ADMIN_CONSOLE:-off}" != "on" ]]; then
  export KC_FEATURES_DISABLED="${KC_FEATURES_DISABLED:+$KC_FEATURES_DISABLED,}admin"
fi
# A group named "Region/Trainers" must not look like Trainers inside Region: the path in the
# token decides who gets a role (docs/group-role-mappings.md).
export KC_SPI_GROUP__JPA__ESCAPE_SLASHES_IN_GROUP_PATH=true
if [[ "${1:-}" == "--print-env" ]]; then
  echo "KC_DB=${KC_DB:-} KC_DB_URL=${KC_DB_URL:-} KC_DB_USERNAME=${KC_DB_USERNAME:-} password_length=${#KC_DB_PASSWORD}"
  echo "KC_HOSTNAME=${KC_HOSTNAME:-} KC_HOSTNAME_BACKCHANNEL_DYNAMIC=${KC_HOSTNAME_BACKCHANNEL_DYNAMIC:-} KC_FEATURES_DISABLED=${KC_FEATURES_DISABLED:-}"
  echo "LMS_WEB_URL=${LMS_WEB_URL:-}"
  echo "escape_group_slashes=$KC_SPI_GROUP__JPA__ESCAPE_SLASHES_IN_GROUP_PATH"
  exit 0
fi
wait_until() {
  for _ in $(seq 1 "${KC_WAIT_SECONDS:-300}"); do
    if "$@" 2>/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}
port_open() (exec 3<>"/dev/tcp/$1/$2")

if [[ -n "${KC_WAIT_FOR:-}" ]]; then
  host="${KC_WAIT_FOR%:*}" port="${KC_WAIT_FOR##*:}"
  if [[ -z "$host" || ! "$port" =~ ^[0-9]+$ || "$host" == "$KC_WAIT_FOR" ]]; then
    echo "KC_WAIT_FOR must be host:port, got '$KC_WAIT_FOR'" >&2
    exit 1
  fi
  if ! wait_until port_open "$host" "$port"; then
    echo "$KC_WAIT_FOR did not answer; exiting so the platform restarts Keycloak" >&2
    exit 1
  fi
fi

kc_bin=$(dirname "$0")
if [[ "${LMS_EMAIL_CODE:-false}" == true && ! -e "$kc_bin/../providers/lms-email-code.jar" ]]; then
  echo 'WARNING: LMS_EMAIL_CODE needs our own Keycloak image. People sign in with their password.' >&2
fi
port=${KC_HTTP_PORT:-8080} path=${KC_HTTP_RELATIVE_PATH:-}
# Keycloak may be served under a prefix such as /auth. The default / adds nothing.
path=${path#/} path=${path%/} path=${path:+/$path}
local_url="http://127.0.0.1:$port$path"

# Keycloak can accept connections while it is still importing the realm. Its minimal image
# has Bash and coreutils, but no curl.
realm_ready() (
  exec 3<>"/dev/tcp/127.0.0.1/$port" || exit 1
  printf 'GET %s/realms/lms HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n' "$path" >&3 &&
    read -r -t 2 _ status _ <&3 && [[ "$status" == 200 ]]
)

# Keycloak's own default when only the password is set.
admin_user=${KC_BOOTSTRAP_ADMIN_USERNAME:-temp-admin}

apply_web_origin() {
  if [[ -z "${KC_BOOTSTRAP_ADMIN_PASSWORD:-}" ]]; then
    echo 'failed to apply LMS_WEB_URL: missing bootstrap admin password' >&2
    return
  fi
  local id
  if ! wait_until realm_ready; then
    echo 'failed to apply LMS_WEB_URL: the lms realm did not become ready in time' >&2
    return
  fi

  # No password in argv and no tokens on disk.
  export KC_CLI_PASSWORD="$KC_BOOTSTRAP_ADMIN_PASSWORD"
  local cli=(timeout -k 5 30 "$kc_bin/kcadm.sh")
  local auth=(--no-config --server "$local_url" --realm master --user "$admin_user" -r lms)
  for attempt in 1 2 3; do
    if id=$("${cli[@]}" get clients "${auth[@]}" -q clientId=lms-web --fields id --format csv --noquotes 2>/dev/null) &&
      [[ "$id" =~ ^[a-zA-Z0-9_-]+$ ]] &&
      "${cli[@]}" update "clients/$id" "${auth[@]}" \
        -s "redirectUris=[\"$LMS_WEB_URL/*\"]" \
        -s "webOrigins=[\"$LMS_WEB_URL\"]" \
        -s "baseUrl=$LMS_WEB_URL" \
        -s "attributes.\"post.logout.redirect.uris\"=$LMS_WEB_URL/*" >/dev/null 2>&1; then
      echo 'applied LMS_WEB_URL to lms-web' >&2
      return
    fi
    if (( attempt < 3 )); then sleep 3; fi
  done
  echo 'failed to apply LMS_WEB_URL: check bootstrap admin credentials and the lms-web client in realm lms' >&2
}

# Runs one of our admin scripts once the realm is ready: its file, what it applies, how long it
# may take, and what else to check when it fails. A script may end by saying what it did instead.
apply() {
  local script=$1 what=$2 limit=$3 check=$4 poll output problem attempts=0 said
  if [[ -z "${KC_BOOTSTRAP_ADMIN_PASSWORD:-}" ]]; then
    echo "WARNING: No bootstrap password. Skipping $what." >&2
    return
  fi
  # Use only this instance and never pass the password in an argument. These
  # exports are confined to the background worker, including on a restart.
  export KEYCLOAK_URL="$local_url"
  export KEYCLOAK_ADMIN_USER="$admin_user"
  export KC_CLI_PASSWORD="$KC_BOOTSTRAP_ADMIN_PASSWORD"
  for ((poll = 1; poll <= 60; poll++)); do
    if realm_ready 2>/dev/null; then
      if output=$(timeout -k 5s "$limit" bash "$kc_bin/$script" </dev/null 2>&1); then
        said=${output##*$'\n'}
        case "$said" in
          unchanged) ;;
          'turned on' | 'turned off' | 'left alone: '*) echo "$what $said." ;;
          *) echo "$what applied." ;;
        esac
        return
      fi
      # A bad setting fails the same way every time. Show only our own message about it, never
      # what the admin CLI printed.
      if problem=$(grep -m1 '^ERROR: [A-Z_]* must be ' <<<"$output"); then
        echo "WARNING: $what failed, and nothing was changed. $problem" >&2
        return
      fi
      if (( ++attempts >= 3 )); then break; fi
    fi
    sleep 5
  done
  echo "WARNING: Applying $what failed. Check readiness, $check and master admin credentials." >&2
}

has_session_settings() {
  [[ -v LMS_SSO_IDLE_SECONDS || -v LMS_SSO_MAX_SECONDS ||
    -v LMS_REMEMBER_ME_IDLE_SECONDS || -v LMS_REMEMBER_ME_MAX_SECONDS ||
    -v LMS_ACCESS_TOKEN_SECONDS || -v LMS_OFFLINE_IDLE_SECONDS || -v LMS_OFFLINE_MAX_SECONDS ]]
}

# Only the updates run in the background, one after the other so small instances never run two
# admin CLIs at once. kc.sh stays PID 1 and receives platform signals.
{
  if [[ -n "${LMS_WEB_URL:-}" ]]; then apply_web_origin; fi
  if has_session_settings; then
    apply apply-session-length.sh 'LMS session lengths' 30s limits
  fi
  # Set but empty counts: that takes the words of an earlier start off again.
  if [[ -v LMS_SIGN_IN_TITLE || -v LMS_SIGN_IN_TEXT ]]; then
    apply apply-sign-in-words.sh 'LMS sign-in words' 60s 'the lms realm'
  fi
  # With only one of the two set, the API's log says which is missing.
  if [[ -n "${SIGN_IN_ACCOUNTS_CLIENT_ID:-}" && -n "${SIGN_IN_ACCOUNTS_CLIENT_SECRET:-}" ]]; then
    apply create-invite-client.sh 'LMS invite client' 120s 'the lms realm'
  fi
  if [[ -n "${BOOTSTRAP_ADMIN_EMAIL:-}" && -n "${FIRST_ADMIN_PASSWORD:-}" ]]; then
    apply first-admin-at-start.sh 'First admin account' 60s 'the lms realm'
  fi
  # Without a mail server this only looks whether an earlier start turned the reset on. The first
  # time with one is slow: each step of the reset is one run of the admin CLI.
  if [[ -n "${KC_BOOTSTRAP_ADMIN_PASSWORD:-}" || -n "${SMTP_HOST:-}" ]]; then
    apply apply-password-reset.sh 'LMS password reset' 600s 'the mail settings, the "LMS reset password" flow'
  fi
} &

# Older Compose files may still bind-mount this script during recovery.
if [[ "${1:-}" != start-dev ]]; then set -- start --import-realm "$@"; fi
exec "$kc_bin/kc.sh" "$@"
