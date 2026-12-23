# shellcheck shell=bash
# The mail server for Keycloak, from the settings the API reads (apps/api/src/mail). The rules are
# the same, so an administrator enters them once. Needs `fail` from the script that reads this.

trimmed() {
  local value=${!1:-}
  value=${value#"${value%%[![:space:]]*}"}
  printf %s "${value%"${value##*[![:space:]]}"}"
}

mail_is_set() {
  [[ -n "$(trimmed SMTP_HOST)" && -n "$(trimmed SMTP_PORT)" && -n "$(trimmed MAIL_FROM)" ]]
}

# json_text NAME VALUE: the value as JSON text. The name is for the message, never the value.
json_text() {
  local value=$2
  [[ ! "$value" =~ [[:cntrl:]] ]] || fail "$1 must be one line without control characters"
  value=${value//\\/\\\\}
  printf '"%s"' "${value//\"/\\\"}"
}

# Mail to this machine never crosses a network, as with a catcher used while trying things out.
is_this_machine() {
  local host=${1,,} octet='[0-9]{1,3}'
  [[ "$host" == localhost || "$host" == *.localhost || "$host" == '[::1]' ||
    "$host" =~ ^127\.$octet\.$octet\.$octet$ ]]
}

check_mail_server() {
  local host='^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$|^\[[0-9A-Fa-f:.]+\]$'
  [[ "$1" =~ $host ]] || fail 'SMTP_HOST must be a host name or an IP address, without a scheme, port or path'
  if [[ ! "$2" =~ ^[0-9]{1,5}$ ]] || (( 10#$2 < 1 || 10#$2 > 65535 )); then
    fail 'SMTP_PORT must be a whole number from 1 to 65535'
  fi
  [[ "$3" == true || "$3" == false ]] || fail 'SMTP_SECURE must be true or false'
}

# "Name <address>" or an address alone, as Keycloak keeps the two apart.
sender_json() {
  local from=$1 address='[^[:space:]<>@]+@[^[:space:]<>@]+' name=
  if [[ "$from" =~ ^([^<>]*)\<($address)\>$ ]]; then
    name=${BASH_REMATCH[1]} from=${BASH_REMATCH[2]}
    name=$(trimmed name)
    name=${name#\"} name=${name%\"}
  elif [[ ! "$from" =~ ^$address$ ]]; then
    fail 'MAIL_FROM must be an address, or a name with one: Name <no-reply@example.com>'
  fi
  from=$(json_text MAIL_FROM "$from") name=$(json_text MAIL_FROM "$name")
  printf '"from": %s, "fromDisplayName": %s' "$from" "$name"
}

login_json() {
  local user=$1 password=$2
  [[ -n "$user" && -n "$password" || -z "$user$password" ]] ||
    fail 'SMTP_USER must be set together with SMTP_PASSWORD, or both left empty'
  if [[ -z "$user" ]]; then
    printf '"auth": "false"'
    return
  fi
  user=$(json_text SMTP_USER "$user")
  password=$(json_text SMTP_PASSWORD "$password")
  printf '"auth": "true", "authType": "basic", "user": %s, "password": %s' "$user" "$password"
}

mail_server_json() {
  local host port secure user sender login starttls=true
  host=$(trimmed SMTP_HOST) port=$(trimmed SMTP_PORT) user=$(trimmed SMTP_USER)
  secure=$(trimmed SMTP_SECURE)
  if [[ -z "$secure" ]]; then
    if [[ "$port" =~ ^0*465$ ]]; then secure=true; else secure=false; fi
  fi
  check_mail_server "$host" "$port" "$secure"
  sender=$(sender_json "$(trimmed MAIL_FROM)")
  # The password is not trimmed: a space may be part of it.
  login=$(login_json "$user" "${SMTP_PASSWORD:-}")
  # Neither a password nor a reset link crosses a network before the connection is encrypted.
  if [[ "$secure" == true ]] || { [[ -z "$user" ]] && is_this_machine "$host"; }; then
    starttls=false
  fi
  printf '{ "host": "%s", "port": "%s", "ssl": "%s", "starttls": "%s", %s, %s }' \
    "$host" "$((10#$port))" "$secure" "$starttls" "$sender" "$login"
}
