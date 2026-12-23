#!/bin/bash
# Puts this install's own heading and line on Keycloak's pages, and takes them off again once the
# settings are empty. The web app reads the same two settings. See docs/learner-themes.md.
set +x
set -euo pipefail
shopt -s inherit_errexit

fail() { echo "ERROR: $*" >&2; exit 1; }

# kcadm reads KC_CLI_PASSWORD, so the password is never on a command line. No token is kept on disk.
[[ -n "${KC_CLI_PASSWORD:-}" ]] || fail "Set KC_CLI_PASSWORD to the administrator's password"
PATH="$PATH:/opt/keycloak/bin"
admin() {
  local verb=$1
  shift
  kcadm.sh "$verb" "$@" --no-config --server "${KEYCLOAK_URL:-http://localhost:8080}" \
    --realm master --user "${KEYCLOAK_ADMIN_USER:-admin}" -r lms
}

# Plain words only: they end up in HTML, in a pattern where { and ' have a meaning, and in JSON.
plain() {
  local text=${1//[[:cntrl:]]/ }
  text=${text//&/\&amp;}
  text=${text//</\&lt;}
  text=${text//>/\&gt;}
  text=${text//\"/\&#34;}
  text=${text//\'/\&#39;}
  text=${text//\{/\&#123;}
  text=${text//\}/\&#125;}
  text=${text//\\/\&#92;}
  # Without the spaces around it, so only spaces is the same as empty.
  text=${text#"${text%%[! ]*}"}
  echo "${text%"${text##*[! ]}"}"
}

TEXTS=localization/en
HEADING=loginTitleHtml
# Tells a heading that was set here from one an administrator wrote in Keycloak.
MARK=lmsSignInWords

title=$(plain "${LMS_SIGN_IN_TITLE:-}")
line=$(plain "${LMS_SIGN_IN_TEXT:-}")
now=$(admin get "$TEXTS")

if [[ "$now" == *"\"$HEADING\""* && "$now" != *"\"$MARK\""* ]]; then
  echo 'left alone: an administrator wrote a heading in Keycloak'
  exit
fi
if [[ -z "$title$line" ]]; then
  if [[ "$now" != *"\"$MARK\""* ]]; then
    echo unchanged
    exit
  fi
  if [[ "$now" == *"\"$HEADING\""* ]]; then admin delete "$TEXTS/$HEADING"; fi
  admin delete "$TEXTS/$MARK"
  echo 'turned off'
  exit
fi

# The same as in the theme's own messages, for the one of the two that is not set.
html="<b>{0} <small>LMS</small></b><p>${title:-Run interactive<br>learning that sticks}</p>"
html+="<p>${line:-Courses, people and results in one place}</p>"
if [[ "$now" == *"\"$html\""* ]]; then
  echo unchanged
  exit
fi
admin create "$TEXTS" -f - <<<"{\"$HEADING\": \"$html\", \"$MARK\": \"on\"}"
echo applied
