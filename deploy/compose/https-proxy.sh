#!/bin/sh
# Starts the HTTPS proxy (Caddyfile) once the addresses in .env fit together. A wrong one stops it
# here with a reason, where Caddy or a failed sign-in would only hint at it.
set -eu

fail() { echo "ERROR: $*" >&2; exit 1; }

# An address people open: https and a name, with nothing after it. Prints the name.
name_in() {
  name=${2#https://}
  case $name in
    "$2" | '' | *[!A-Za-z0-9.-]*) fail "$1 must look like https://$3, with nothing after the name. It is '$2'." ;;
  esac
  printf %s "$name" | tr '[:upper:]' '[:lower:]'
}

web=$(name_in LMS_WEB_URL "$LMS_WEB_URL" learn.example.org)
auth=$(name_in KC_HOSTNAME "$KC_HOSTNAME" auth.example.org)
[ "$web" != "$auth" ] || fail "LMS_WEB_URL and KC_HOSTNAME need two different names."
[ "$KC_PROXY_HEADERS" = xforwarded ] || fail "Set KC_PROXY_HEADERS=xforwarded, or sign-in breaks behind the proxy."

TLS_FILES=
if [ -n "$TLS_CERT_DIR" ]; then
  # Never fall back to asking for a certificate: an install with its own may have no internet.
  for file in fullchain.pem privkey.pem; do
    [ -r "/certs/$file" ] || fail "TLS_CERT_DIR ($TLS_CERT_DIR) has no readable $file."
  done
  TLS_FILES='tls /certs/fullchain.pem /certs/privkey.pem'
fi
export TLS_FILES

config=/tmp/Caddyfile
cp /etc/caddy/Caddyfile "$config"
case $SCORM_CONTENT_ORIGIN in
  '' | http://*) ;; # No public content host, so the API keeps these courses off.
  *)
    content=$(name_in SCORM_CONTENT_ORIGIN "$(printf %s "$SCORM_CONTENT_ORIGIN" | sed 's|^https://\*\.|https://|')" lms-content.example.net)
    [ "$content" != "$web" ] && [ "$content" != "$auth" ] || fail "SCORM_CONTENT_ORIGIN needs a name of its own."
    case $SCORM_CONTENT_ORIGIN in
      https://\**)
        [ -n "$TLS_FILES" ] || fail "SCORM_CONTENT_ORIGIN starts with *, which needs your own wildcard certificate in TLS_CERT_DIR. See docs/deploy.md."
        content="*.$content"
        ;;
    esac
    printf '\nhttps://%s {\n\timport site\n\treverse_proxy api:4000\n}\n' "$content" >>"$config"
    ;;
esac

exec caddy run --config "$config" --adapter caddyfile
