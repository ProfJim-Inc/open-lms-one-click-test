#!/usr/bin/env bash
# Fails if the public repo mentions customers, internal hosts or paid fonts.
# The list itself is private: CI reads it from the PRIVATE_NAMES secret (one term per line);
# locally, put it in scripts/private-names.txt, which git ignores.
set -euo pipefail
cd "$(dirname "$0")/.."
list=$(mktemp); trap 'rm -f "$list"' EXIT
{ [ -f scripts/private-names.txt ] && cat scripts/private-names.txt; printf '%s\n' "${PRIVATE_NAMES:-}"; } \
  | sed '/^[[:space:]]*$/d' > "$list"
if [ ! -s "$list" ]; then
  if [ "${PR_FROM_FORK:-}" = "true" ]; then
    # GitHub gives no secrets to fork PRs; a maintainer re-runs the check after merging.
    echo "::warning::Fork pull request: PRIVATE_NAMES is not available, so this check is skipped."
    exit 0
  fi
  if [ -n "${CI:-}" ]; then
    echo "The PRIVATE_NAMES secret is empty, so this check cannot run. Set it in the repo settings." >&2
    exit 1
  fi
  echo "No private-name list given (scripts/private-names.txt or PRIVATE_NAMES); skipping locally."
  exit 0
fi
if git grep -n -i -F -f "$list" -- .; then
  echo "Private names found above. Remove them before merging." >&2
  exit 1
fi
