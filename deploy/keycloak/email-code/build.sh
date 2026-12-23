#!/bin/bash
# Builds the add-on for sign-in with an emailed code: build.sh KEYCLOAK_FOLDER OUTPUT_JAR
# Needs a JDK 21 and nothing else, because everything it uses is in Keycloak itself.
set -euo pipefail
keycloak=$1 output=$2
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -r "$here/resources/." "$work"
javac --release 21 -proc:none -Xlint:all,-classfile,-path -Werror -d "$work" -cp "$keycloak/lib/lib/main/*:$keycloak/lib/lib/boot/*" "$here"/java/openlms/signin/*.java
# The same files give the same jar, whenever and wherever it is built.
jar --create --file "$output" --date=2026-01-01T00:00:00Z -C "$work" .
