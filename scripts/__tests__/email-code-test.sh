#!/usr/bin/env bash
# Sign-in with an emailed code on a real Keycloak, in the image we publish.
# Needs Docker, Python, curl and openssl, and ports 8025 and 8080.
set +x
set -euo pipefail
cd "$(dirname "$0")/../.."

image=lms-keycloak-email-code net=lms-email-code
KEYCLOAK_ADMIN_PASSWORD=$(openssl rand -hex 16)
export KEYCLOAK_ADMIN_PASSWORD

cleanup() {
  local status=$?
  # Ids and states only: no address and no code.
  if (( status != 0 )); then
    docker logs --tail 60 "$net-keycloak" 2>&1 |
      sed -E -e 's#[^ "=,<>]+@[^ "=,<>]+#[address]#g' -e 's#\b[0-9]{6}\b#[digits]#g' || true
  fi
  docker rm -f "$net-keycloak" "$net-mail" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker build -q -f deploy/docker/keycloak.Dockerfile -t "$image" . >/dev/null
docker network create "$net" >/dev/null
docker run -d --name "$net-mail" --network "$net" --network-alias mail \
  -p 127.0.0.1:8025:8025 axllent/mailpit:v1.35.1 >/dev/null
docker run -d --name "$net-keycloak" --network "$net" -p 127.0.0.1:8080:8080 \
  -e KC_BOOTSTRAP_ADMIN_USERNAME=admin -e KC_BOOTSTRAP_ADMIN_PASSWORD="$KEYCLOAK_ADMIN_PASSWORD" \
  -e LMS_EMAIL_CODE=true "$image" start-dev --import-realm >/dev/null
timeout 240 bash -c 'until curl -sf -o /dev/null http://localhost:8080/realms/lms; do sleep 2; done'
python3 -u scripts/__tests__/email-code-test.py
