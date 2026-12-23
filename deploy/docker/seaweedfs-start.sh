#!/bin/sh
# Starts SeaweedFS with S3 keys, so the file store refuses requests without them.
# S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are required; the API gets the same pair.
set -eu
: "${S3_ACCESS_KEY_ID:?S3_ACCESS_KEY_ID is not set}"
: "${S3_SECRET_ACCESS_KEY:?S3_SECRET_ACCESS_KEY is not set}"
# The keys go into JSON as-is, so allow only printable ASCII without quotes or backslashes.
# tr counts every byte outside space..~ (newlines, tabs and other control characters too).
keys="$S3_ACCESS_KEY_ID$S3_SECRET_ACCESS_KEY"
other=$(printf '%s' "$keys" | LC_ALL=C tr -d ' -~' | wc -c)
case "$keys" in *'"'* | *'\'*) other=1 ;; esac
if [ "$other" -ne 0 ]; then
  echo "S3 keys may only contain printable ASCII, without quotes or backslashes" >&2
  exit 1
fi
config="${S3_CONFIG_PATH:-/tmp/s3.json}"
umask 077
printf '{"identities":[{"name":"lms","credentials":[{"accessKey":"%s","secretKey":"%s"}],"actions":["Admin","Read","List","Tagging","Write"]}]}\n' \
  "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY" >"$config"
if [ "${1:-}" = "--print-config" ]; then
  cat "$config"
  exit 0
fi
if [ "${1:-}" = "--loopback" ]; then
  # The one-container launcher picks ports that leave the platform's port free.
  set -- -ip=127.0.0.1 -ip.bind=127.0.0.1 -volume.port="$VOLUME_PORT" \
    -master.port="$MASTER_PORT" -filer.port="$FILER_PORT" -s3.port="$S3_PORT" \
    -s3.port.iceberg=0 -s3.port.lance=0
else
  set -- -ip.bind=0.0.0.0 -s3.port=8333
fi
exec /usr/bin/weed server "$@" -dir=/data -s3 -s3.config="$config"
