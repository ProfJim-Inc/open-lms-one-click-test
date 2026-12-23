#!/bin/bash
# Installs Open LMS on a new Ubuntu or Debian server, with HTTPS. For trials (docs/deploy.md).
# Paste this into the cloud's "startup script" or "user data" box and create the server:
#
#   #!/bin/bash
#   export ADMIN_EMAIL=you@example.org
#   curl -fsSL https://raw.githubusercontent.com/ProfJim-Inc/open-lms/main/deploy/one-click/server.sh | bash
#
# Without names of your own the addresses come from sslip.io and nip.io, which turn the server's IP
# address into names. For your own, point three names at the server first, then also export:
#   LMS_WEB_URL=https://learn.example.org  KC_HOSTNAME=https://auth.example.org
#   SCORM_CONTENT_ORIGIN=https://lms-content.example.net  (optional, see docs/deploy.md)
# Optional: REQUIRE_ADMIN_MFA=false, OPEN_LMS_REPO, OPEN_LMS_REF and OPEN_LMS_DIR.
set +x
# In one function, so a download that breaks off half way runs nothing.
main() {
  set -euo pipefail
  umask 022
  export HOME=${HOME:-/root} DEBIAN_FRONTEND=noninteractive
  local dir=${OPEN_LMS_DIR:-/opt/open-lms} login=/root/open-lms-login.txt
  local repo=${OPEN_LMS_REPO:-https://github.com/ProfJim-Inc/open-lms.git} ref=${OPEN_LMS_REF:-main}

  say() { echo "$(date -u +%T) $*"; }
  fail() { echo "ERROR: $*" >&2; exit 1; }

  [[ $(id -u) == 0 ]] || fail "Run this as root."
  [[ "${ADMIN_EMAIL:-}" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] ||
    fail "Set ADMIN_EMAIL to the first admin's email address."
  [[ ! -e "$dir" ]] || fail "$dir is already there. To upgrade it, see docs/upgrade.md in that folder."
  command -v apt-get >/dev/null || fail "This needs Ubuntu or Debian."
  (( $(awk '/^MemTotal:/ {print $2}' /proc/meminfo) > 3500000 )) || fail "The server needs at least 4 GB of memory."
  (( $(df --output=avail -k / | tail -1) > 15000000 )) || fail "The server needs at least 15 GB of free disk space."

  # The login message says where to look, before and after the install is done.
  if [[ -d /etc/update-motd.d ]]; then
    cat >/etc/update-motd.d/99-open-lms <<END
#!/bin/sh
if [ -e $login ]; then echo "Open LMS is ready. For the address and first password: cat $login"
else echo "Open LMS is being installed, or it failed. See: tail /var/log/cloud-init-output.log"; fi
END
    chmod 755 /etc/update-motd.d/99-open-lms
  fi

  say "Installing Docker"
  apt-get -qq -o DPkg::Lock::Timeout=600 update
  apt-get -qq -o DPkg::Lock::Timeout=600 install -y ca-certificates curl git openssl >/dev/null
  command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh >/dev/null
  docker compose version

  # Building the images needs more memory than running them.
  if (( $(awk '/^(MemTotal|SwapTotal):/ {sum += $2} END {print sum}' /proc/meminfo) < 7500000 )); then
    say "Adding 4 GB of swap for the build"
    fallocate -l 4G /open-lms.swap && chmod 600 /open-lms.swap && mkswap /open-lms.swap >/dev/null
    swapon /open-lms.swap
    echo '/open-lms.swap none swap sw 0 0' >>/etc/fstab
  fi

  local web=${LMS_WEB_URL:-} auth=${KC_HOSTNAME:-} content=${SCORM_CONTENT_ORIGIN:-}
  if [[ -z "$web$auth" ]]; then
    local ip
    ip=$(curl -4fsS --retry 5 https://api.ipify.org) || fail "Could not find the server's public address."
    [[ "$ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || fail "Could not find the server's public address."
    ip=${ip//./-}
    web=https://learn.$ip.sslip.io auth=https://auth.$ip.sslip.io
    # Courses run from a domain that shares nothing with the LMS's, so another service names it.
    content=${content:-https://lms-content.$ip.nip.io}
  fi
  [[ -n "$web" && -n "$auth" ]] || fail "Set both LMS_WEB_URL and KC_HOSTNAME, or neither."

  say "Getting the code"
  git clone -q --depth 1 --branch "$ref" "$repo" "$dir"
  cd "$dir"
  (
    umask 077
    cp .env.example .env
    put() {
      sed -i "/^#\? *$1=/d" .env
      printf '%s=%s\n' "$1" "$2" >>.env
    }
    put POSTGRES_PASSWORD "$(openssl rand -hex 24)"
    put KEYCLOAK_ADMIN_PASSWORD "$(openssl rand -hex 24)"
    put BOOTSTRAP_ADMIN_EMAIL "$ADMIN_EMAIL"
    put COMPOSE_PROFILES https
    put LMS_WEB_URL "$web"
    put KC_HOSTNAME "$auth"
    put KC_PROXY_HEADERS xforwarded
    put LMS_WEB_PORT 127.0.0.1:3000
    put LMS_API_PORT 127.0.0.1:4000
    put SCORM_CONTENT_ORIGIN "$content"
    put SIGN_IN_ACCOUNTS_URL http://keycloak:8080
    put SIGN_IN_ACCOUNTS_CLIENT_ID lms-accounts
    put SIGN_IN_ACCOUNTS_CLIENT_SECRET "$(openssl rand -hex 32)"
    put REQUIRE_ADMIN_MFA "${REQUIRE_ADMIN_MFA:-true}"
  )

  say "Building and starting the LMS. This takes a few minutes."
  docker compose -f deploy/compose/docker-compose.yml --env-file .env up -d --build --wait --quiet-pull

  say "Waiting for $web"
  local tries=60
  until curl -fs -o /dev/null "$web/health" && curl -fs -o /dev/null "$auth/realms/lms"; do
    (( tries-- )) || fail "The LMS runs, but $web or $auth does not answer. Are ports 80 and 443 open?"
    sleep 5
  done

  # The password goes only into this file, never into the cloud's install log.
  (umask 077 && bash scripts/first-admin.sh >"$login.part" && mv "$login.part" "$login") ||
    fail "The LMS runs, but the first admin's account was not made. Try: bash $dir/scripts/first-admin.sh"
  say "Open LMS is ready at $web/admin. For the first password: cat $login"
}
main
