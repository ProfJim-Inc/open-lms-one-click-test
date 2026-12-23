# shellcheck shell=bash
# The steps of a password reset, for a realm that was made before lms-realm.json had them. A test
# keeps the two the same. Needs `fail` and `admin` from the script that reads this.

RESET_FLOW='LMS reset password'

# flow | step | requirement | name of the step's settings. A step called "LMS ..." is a flow of
# its own, whose steps are the rows below that start with its name.
RESET_STEPS=(
  "$RESET_FLOW|reset-credentials-choose-user|REQUIRED|"
  "$RESET_FLOW|reset-credential-email|REQUIRED|LMS reset mail"
  "$RESET_FLOW|LMS reset directory sign-in|CONDITIONAL|"
  "$RESET_FLOW|LMS reset has a password|CONDITIONAL|"
  "$RESET_FLOW|LMS reset has no password|CONDITIONAL|"
  "$RESET_FLOW|LMS reset code|CONDITIONAL|"
  "$RESET_FLOW|LMS reset admin without a code|CONDITIONAL|"
  "$RESET_FLOW|reset-password|REQUIRED|"
  'LMS reset directory sign-in|conditional-user-attribute|REQUIRED|LMS reset from a directory'
  'LMS reset directory sign-in|deny-access-authenticator|REQUIRED|LMS reset refuse directory'
  'LMS reset has a password|conditional-user-configured|REQUIRED|'
  'LMS reset has a password|auth-password-form|ALTERNATIVE|'
  'LMS reset has a password|LMS reset password found|REQUIRED|'
  'LMS reset password found|allow-access-authenticator|REQUIRED|'
  'LMS reset has no password|conditional-sub-flow-executed|REQUIRED|LMS reset password not found'
  'LMS reset has no password|deny-access-authenticator|REQUIRED|LMS reset refuse no password'
  'LMS reset code|conditional-user-configured|REQUIRED|'
  'LMS reset code|auth-otp-form|REQUIRED|'
  'LMS reset admin without a code|conditional-user-role|REQUIRED|LMS reset admin'
  'LMS reset admin without a code|conditional-sub-flow-executed|REQUIRED|LMS reset code not entered'
  'LMS reset admin without a code|deny-access-authenticator|REQUIRED|LMS reset refuse admin'
)

declare -A RESET_SETTINGS=(
  ['LMS reset mail']='{ "force-login": "true" }'
  ['LMS reset from a directory']='{ "attribute_name": "LDAP_ID", "attribute_expected_value": ".+", "regex": "true", "not": "false" }'
  ['LMS reset refuse directory']='{ "denyErrorMessage": "resetOtherSignInMessage" }'
  ['LMS reset password not found']='{ "flow_to_check": "LMS reset has a password", "check_result": "not-executed" }'
  ['LMS reset refuse no password']='{ "denyErrorMessage": "resetOtherSignInMessage" }'
  ['LMS reset admin']='{ "condUserRole": "lms-admin", "negate": "false" }'
  ['LMS reset code not entered']='{ "flow_to_check": "LMS reset code", "check_result": "not-executed" }'
  ['LMS reset refuse admin']='{ "denyErrorMessage": "resetAdminWithoutCodeMessage" }'
)

is_flow() { [[ "$1" == 'LMS '* ]]; }
steps_address() { printf 'authentication/flows/%s/executions' "${1// /%20}"; }

# Both lists have one line for each step, in order: level|requirement|step|name of its settings.
wanted_steps() {
  local flow=$1 level=$2 row parent step requirement settings
  for row in "${RESET_STEPS[@]}"; do
    IFS='|' read -r parent step requirement settings <<<"$row"
    if [[ "$parent" != "$flow" ]]; then continue; fi
    echo "$level|$requirement|$step|$settings"
    if is_flow "$step"; then wanted_steps "$step" $((level + 1)); fi
  done
}
found_steps() {
  local level requirement step settings name
  admin get "$(steps_address "$RESET_FLOW")" --format csv --noquotes \
    --fields level,requirement,providerId,alias,displayName |
    while IFS=, read -r level requirement step settings name; do
      # Only a flow has no provider, and only its shown name is one that we gave.
      echo "$level|$requirement|${step:-$name}|$settings"
    done
}

# One line for each of our settings in the JSON read: "alias" : "name"|"key" : "value". They are
# sorted, because Keycloak gives the keys in no fixed order.
settings_in() {
  local text='"([^"\\]|\\.)*"' names line pair
  names=$(IFS='|'; echo "${!RESET_SETTINGS[*]}")
  tr -d '\n' |
    { grep -oE "\"alias\" *: *\"($names)\" *, *\"config\" *: *\{([^{}\"]|$text)*\}" || true; } |
    while IFS= read -r line; do
      while IFS= read -r pair; do
        echo "${line%%,*}|${pair/\": /\" : }"
      done < <(grep -oE "$text *: *$text" <<<"${line#*\{}")
    done | sort
}

wanted_flow() {
  local name
  wanted_steps "$RESET_FLOW" 0
  for name in "${!RESET_SETTINGS[@]}"; do
    printf '"alias" : "%s", "config" : %s\n' "$name" "${RESET_SETTINGS[$name]}"
  done | settings_in
}
# The export is the one call that gives every value at once. It only reads.
found_flow() {
  local realm_file
  found_steps
  realm_file=$(admin create partial-export -b '{}' -o)
  settings_in <<<"$realm_file"
}

# add_flow PARENT NAME PRIORITY: Keycloak adds it switched off. switch_flows_on does the rest.
add_flow() {
  admin create "$(steps_address "$1")/flow" -i -f - \
    <<<"{ \"alias\": \"$2\", \"type\": \"basic-flow\", \"priority\": $3 }"
}
# add_step PARENT_ID STEP REQUIREMENT PRIORITY
add_step() {
  admin create authentication/executions -i -f - \
    <<<"{ \"parentFlow\": \"$1\", \"authenticator\": \"$2\", \"requirement\": \"$3\", \"priority\": $4 }"
}
add_settings() {
  admin create "authentication/executions/$1/config" -f - \
    <<<"{ \"alias\": \"$2\", \"config\": ${RESET_SETTINGS[$2]} }"
}

switch_flows_on() {
  local -A requirements
  local level requirement step id priority flow name found
  while IFS='|' read -r level requirement step _; do
    requirements[$step]=$requirement
  done < <(wanted_steps "$RESET_FLOW" 0)
  found=$(admin get "$(steps_address "$RESET_FLOW")" --format csv --noquotes \
    --fields id,priority,authenticationFlow,displayName)
  while IFS=, read -r id priority flow name; do
    if [[ "$flow" != true ]]; then continue; fi
    admin update "$(steps_address "$RESET_FLOW")" -f - \
      <<<"{ \"id\": \"$id\", \"requirement\": \"${requirements[$name]}\", \"priority\": $priority }"
  done <<<"$found"
}

build_reset_flow() {
  local -A ids priorities
  local row parent step requirement settings id
  ids[$RESET_FLOW]=$(admin create authentication/flows -i -f - \
    <<<"{ \"alias\": \"$RESET_FLOW\", \"providerId\": \"basic-flow\", \"topLevel\": true, \"builtIn\": false }")
  for row in "${RESET_STEPS[@]}"; do
    IFS='|' read -r parent step requirement settings <<<"$row"
    priorities[$parent]=$((${priorities[$parent]:-0} + 10))
    if is_flow "$step"; then
      ids[$step]=$(add_flow "$parent" "$step" "${priorities[$parent]}")
      continue
    fi
    id=$(add_step "${ids[$parent]}" "$step" "$requirement" "${priorities[$parent]}")
    if [[ -n "$settings" ]]; then add_settings "$id" "$settings"; fi
  done
  switch_flows_on
}

reset_flow_id() {
  local flows id name
  flows=$(admin get authentication/flows --fields id,alias --format csv --noquotes)
  while IFS=, read -r id name; do
    if [[ "$name" == "$RESET_FLOW" ]]; then echo "$id"; fi
  done <<<"$flows"
}

# ensure_reset_flow IN_USE: the flow as it should be, or an error. A flow that is not in use yet is
# one that a cut-off start left half made, so it is made again.
ensure_reset_flow() {
  local in_use=$1 id wanted found
  wanted=$(wanted_flow)
  id=$(reset_flow_id)
  if [[ -n "$id" ]]; then
    found=$(found_flow)
    if [[ "$found" == "$wanted" ]]; then return; fi
    [[ "$in_use" != true ]] || fail "the flow \"$RESET_FLOW\" was changed by hand, so nothing was applied"
    admin delete "authentication/flows/$id"
  fi
  build_reset_flow
  found=$(found_flow)
  [[ "$found" == "$wanted" ]] || fail "the flow \"$RESET_FLOW\" could not be made"
}
