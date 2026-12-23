"""Exercise the real SAML broker on a fresh, disposable Compose Keycloak only."""

import base64
import json
import os
import secrets
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import NamedTuple
from urllib.request import Request, urlopen

from keycloak_sign_in import (
    CLIENT,
    KC,
    OIDC,
    PERIOD,
    SP,
    KeycloakAdmin,
    SignIn,
    request_tokens,
    totp,
)

SCHOOL, OTHER = "test-school", "other-school"
OTHER_GROUPS = ["Art", "Math"]
GROUP_ATTRIBUTES = {f"samlGroups.{alias}" for alias in (SCHOOL, OTHER)}
EMAIL = "pilot@example.org"
PASSWORD = secrets.token_urlsafe(24)
NAME_ID = "urn:oasis:names:tc:SAML:2.0:nameid-format:persistent"
SAML_CLAIMS = {"saml_groups", "saml_idp"}


keycloak = KeycloakAdmin()
admin = keycloak.request

# Each school has its own signing keys and a pilot with the same email address.
mappers = [
    {
        "name": field,
        "protocol": "saml",
        "protocolMapper": "saml-user-property-mapper",
        "config": {"user.attribute": field, "attribute.name": field},
    }
    for field in ("email", "firstName", "lastName")
]
mappers.append(
    {
        "name": "groups",
        "protocol": "saml",
        "protocolMapper": "saml-group-membership-mapper",
        "config": {"attribute.name": "groups", "single": "true", "full.path": "false"},
    }
)


def install_school(alias, groups):
    idp = f"{KC}/realms/{alias}"
    acs = f"{SP}/broker/{alias}/endpoint"
    admin(
        "",
        {
            "realm": alias,
            "enabled": True,
            "clients": [
                {
                    "protocol": "saml",
                    "clientId": SP,
                    "redirectUris": [acs],
                    "attributes": {
                        "saml.client.signature": "false",
                        "saml.assertion.signature": "true",
                        "saml.server.signature": "true",
                        "saml_name_id_format": "persistent",
                    },
                    "protocolMappers": mappers,
                }
            ],
            "groups": [{"name": name} for name in groups],
            "users": [
                {
                    "username": "pilot",
                    "enabled": True,
                    "email": EMAIL,
                    "emailVerified": True,
                    "firstName": "Test",
                    "lastName": "Pilot",
                    "credentials": [{"type": "password", "value": PASSWORD}],
                }
            ],
        },
    )
    # Join by ID so a leading slash is part of the school group's literal name.
    pilot = admin(f"/{alias}/users?username=pilot&exact=true")[0]
    memberships = {}
    for group in admin(f"/{alias}/groups"):
        path = f"/{alias}/users/{pilot['id']}/groups/{group['id']}"
        admin(path, method="PUT")
        memberships[group["name"]] = path

    # Have the broker parse actual IdP metadata, then use its issuer, endpoint and certificate.
    metadata = admin(
        "/lms/identity-provider/import-config",
        {
            "providerId": "saml",
            "fromUrl": idp + "/protocol/saml/descriptor",
        },
    )
    assert metadata["idpEntityId"] == idp
    assert metadata["singleSignOnServiceUrl"] == idp + "/protocol/saml"
    assert metadata["validateSignature"] == "true" and metadata["signingCertificate"]
    settings = json.loads(Path("deploy/keycloak/saml-idp.template.json").read_text())
    provider = settings["provider"]
    provider["alias"] = alias
    provider["config"]["entityId"] = SP
    for key in ("idpEntityId", "singleSignOnServiceUrl"):
        provider["config"][key] = metadata[key]
    # Put the disposable SP's unrelated certificate first to test validation during key rotation.
    dummy = next(
        key["certificate"] for key in admin("/lms/keys")["keys"] if key["algorithm"] == "RS256"
    )
    assert dummy != metadata["signingCertificate"]
    provider["config"]["signingCertificate"] = dummy + "," + metadata["signingCertificate"]
    with tempfile.NamedTemporaryFile(mode="w") as file:
        json.dump(settings, file)
        file.flush()
        subprocess.run(
            ["node", "scripts/add-saml-idp.mjs", file.name],
            check=True,
            env={
                "PATH": os.environ["PATH"],
                "KEYCLOAK_URL": KC,
                "KEYCLOAK_ADMIN_TOKEN": keycloak.token,
            },
        )

    instance = admin(f"/lms/identity-provider/instances/{alias}")
    assert instance["postBrokerLoginFlowAlias"] == "LMS after SSO"
    installed = instance["config"]
    assert installed["signingCertificate"].split(",") == [dummy, metadata["signingCertificate"]]
    assert installed["validateSignature"] == installed["wantAssertionsSigned"] == "true"
    assert installed["principalType"] == "SUBJECT" and installed["allowedClockSkew"] == "5"
    assert any(
        event["resourcePath"] == f"identity-provider/instances/{alias}"
        and event["operationType"] == "UPDATE"
        and json.loads(event["representation"])["enabled"] is True
        for event in admin("/lms/admin-events")
    )
    return memberships


def check_group_profile():
    attributes = {a["name"]: a for a in admin("/lms/users/profile")["attributes"]}
    for name in GROUP_ATTRIBUTES:
        assert attributes[name]["multivalued"] is True
        assert attributes[name]["permissions"] == {"view": ["admin"], "edit": ["admin"]}


initial_groups = ["/Admins", "Math", "Science", "lms-admin"]
memberships = install_school(SCHOOL, initial_groups)
install_school(OTHER, OTHER_GROUPS)
check_group_profile()

ACS = f"{SP}/broker/{SCHOOL}/endpoint"
md = "{urn:oasis:names:tc:SAML:2.0:metadata}"
with urlopen(ACS + "/descriptor") as response:
    entity = ET.parse(response).getroot()
assert entity.tag == md + "EntityDescriptor" and entity.get("entityID") == SP
sp = entity.find(md + "SPSSODescriptor")
assert sp is not None
assert "urn:oasis:names:tc:SAML:2.0:protocol" in sp.get("protocolSupportEnumeration", "").split()
assert sp.get("WantAssertionsSigned") == "true" and sp.findtext(md + "NameIDFormat") == NAME_ID
assert any(
    service.get("Location") == ACS
    and service.get("Binding") == "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"
    for service in sp.findall(md + "AssertionConsumerService")
)
assert {item.get("Name") for item in sp.iter(md + "RequestedAttribute")} == {
    "email",
    "firstName",
    "lastName",
    "groups",
}
print("Keycloak accepted the test IdP metadata and published the expected SP descriptor.")


def check_prompt(page):
    assert page.action and page.action.startswith(SP + "/login-actions/post-broker-login?")
    assert "otp" in page.inputs and "code" not in page.inputs


def complete_otp(session, form, secret, wrong_first):
    check_prompt(form)
    # Keycloak refuses a reused code. Wait one second into the next interval.
    time.sleep(PERIOD + 1 - time.time() % PERIOD)
    now = time.time()
    if wrong_first:
        # Avoid an accidental match in Keycloak's adjacent time windows.
        valid = {totp(secret, now + step * PERIOD) for step in (-1, 0, 1)}
        wrong = next(f"{n:06}" for n in range(4) if f"{n:06}" not in valid)
        form = session.submit(form, otp=wrong)
        check_prompt(form)
    return session.submit(form, otp=totp(secret, now))


def broker_login(alias=SCHOOL, link_to=None):
    session = SignIn()
    login = session.start(kc_idp_hint=alias)
    assert login.action and login.action.startswith(f"{KC}/realms/{alias}/login-actions/authenticate")
    assertion = session.submit(login, username="pilot", password=PASSWORD)
    assert assertion.action == f"{SP}/broker/{alias}/endpoint" and assertion.fields["SAMLResponse"]
    saml = "{urn:oasis:names:tc:SAML:2.0:assertion}"
    response_xml = ET.fromstring(base64.b64decode(assertion.fields["SAMLResponse"]))
    name_id = response_xml.find(f"{saml}Assertion/{saml}Subject/{saml}NameID")
    assert name_id is not None and name_id.get("Format") == NAME_ID
    assert name_id.text and name_id.text != EMAIL
    if link_to:
        # Link by the second school's actual persistent NameID before the broker consumes it.
        admin(
            f"{link_to}/federated-identity/{alias}",
            {"identityProvider": alias, "userId": name_id.text, "userName": name_id.text},
        )
    return session, session.submit(assertion), name_id.text


def token_payload(token):
    payload = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))


def check_groups(bearer, claims, alias, expected):
    assert claims["saml_idp"] == alias
    assert sorted(claims.get("saml_groups", {}).get(alias, [])) == expected
    assert not claims.get("groups")  # No local memberships, even for the school group "/Admins".
    # Verify the actual access token with the API and check its exact mapping keys.
    result = subprocess.run(
        ["node", "--import", "tsx", "../../scripts/saml-token-groups.mjs", SP],
        cwd="apps/api",
        env={"PATH": os.environ["PATH"]},
        input=bearer,
        stdout=subprocess.PIPE,
        text=True,
        check=True,
    )
    assert sorted(json.loads(result.stdout)) == [f"saml:{alias}:{name}" for name in expected]


class Login(NamedTuple):
    alias: str
    user: dict
    name_id: str
    secret: str | None
    refresh_token: str


def check_refresh(login, expected):
    tokens = request_tokens(
        OIDC,
        client_id=CLIENT["client_id"],
        grant_type="refresh_token",
        refresh_token=login.refresh_token,
    )
    bearer = tokens["access_token"]
    claims = token_payload(bearer)
    assert claims["sub"] == login.user["sub"]
    # Keycloak emits all stored memberships. The API must select only the session's school.
    assert {k: sorted(v) for k, v in claims["saml_groups"].items() if v} == expected
    check_groups(bearer, claims, login.alias, expected[login.alias])


def sign_in(
    alias=SCHOOL,
    *,
    link_to=None,
    expected_groups=None,
    admin_role=False,
    secret=None,
    wrong_first=False,
):
    session, result, subject = broker_login(alias, link_to)
    challenged = secret is not None
    if challenged:
        result = complete_otp(session, result, secret, wrong_first)
    elif admin_role:
        assert result.action and result.action.startswith(SP + "/login-actions/required-action?")
        assert "totp" in result.inputs and "code" not in result.inputs
        secret = result.fields["totpSecret"]
        assert secret
        result = session.submit(result, totp=totp(secret, time.time()), userLabel="Test")
    else:
        assert result.inputs.isdisjoint({"totp", "otp", "totpSecret"})
    tokens = session.exchange_tokens(result)
    bearer = tokens["access_token"]
    # The API takes otp in amr as admin proof. Setting up a device isn't proof, and neither is a
    # code from someone without lms-admin, whose device the school could have enrolled.
    claims = token_payload(bearer)
    if expected_groups is not None:
        check_groups(bearer, claims, alias, expected_groups)
    amr = claims.get("amr", [])
    assert isinstance(amr, list) and ("otp" in amr) == (challenged and admin_role)
    roles = claims.get("realm_access", {}).get("roles", [])
    assert isinstance(roles, list) and ("lms-admin" in roles) == admin_role
    info = Request(OIDC + "/userinfo", headers={"Authorization": "Bearer " + bearer})
    with urlopen(info) as response:
        user = json.load(response)
        assert claims["sub"] == user["sub"]
        for data in (user, token_payload(tokens["id_token"])):
            assert SAML_CLAIMS.isdisjoint(data)
            assert {"groups", *GROUP_ATTRIBUTES}.isdisjoint(data)
        return Login(alias, user, subject, secret, tokens["refresh_token"])


first = sign_in(expected_groups=initial_groups)
user = first.user
assert user["email"] == EMAIL and user["email_verified"] is False
assert user["given_name"] == "Test" and user["family_name"] == "Pilot"
account = "/lms/users/" + user["sub"]
(link,) = admin(account + "/federated-identity")
assert link["identityProvider"] == SCHOOL and link["userId"] == first.name_id
assert sorted(admin(account)["attributes"][f"samlGroups.{SCHOOL}"]) == initial_groups
print("Keycloak accepted the second certificate and linked the login by persistent NameID.")

# Verify the address locally, then link a second school to the same account.
admin(account, {"emailVerified": True}, "PUT")
other = sign_in(OTHER, link_to=account, expected_groups=OTHER_GROUPS)
assert other.user["sub"] == user["sub"]
links = {item["identityProvider"]: item for item in admin(account + "/federated-identity")}
assert links[SCHOOL] == link and links[OTHER]["userId"] == other.name_id
check_refresh(first, {SCHOOL: initial_groups, OTHER: OTHER_GROUPS})

admin(memberships["Science"], method="DELETE")
remaining_groups = ["/Admins", "Math", "lms-admin"]
again = sign_in(expected_groups=remaining_groups)
assert again.name_id == first.name_id
assert again.user["sub"] == user["sub"] and again.user["email_verified"] is True
assert sorted(admin(account)["attributes"][f"samlGroups.{SCHOOL}"]) == remaining_groups
check_refresh(other, {SCHOOL: remaining_groups, OTHER: OTHER_GROUPS})
print("Each session kept its own school groups on refresh. Repeat sign-in dropped Science.")

# Only a local lms-admin grant changes the flow, even with an identically named school group.
role = admin("/lms/roles/lms-admin")
mapping = account + "/role-mappings/realm"
admin(mapping, [role])
enrolled = sign_in(admin_role=True)
assert enrolled.user["sub"] == user["sub"] and enrolled.secret
print("A local admin grant required authenticator setup without granting OTP evidence yet.")

verified = sign_in(admin_role=True, secret=enrolled.secret)
assert verified.user["sub"] == user["sub"]
retried = sign_in(admin_role=True, secret=enrolled.secret, wrong_first=True)
assert retried.user["sub"] == user["sub"]
print("Brokered admin tokens contained OTP evidence. A wrong code returned only the OTP form.")

# Waiting for new codes can outlast the master realm's short-lived admin token.
admin = KeycloakAdmin().request
admin(mapping, [role], "DELETE")
voluntary = sign_in(secret=enrolled.secret)
assert voluntary.user["sub"] == user["sub"]
print("Without the local role a code was still asked for, but it gave no admin evidence.")


def upgrade(*options):
    return subprocess.run(
        ["node", "scripts/apply-saml-flow.mjs", *options, "--all-saml"],
        check=True,
        env={"PATH": os.environ["PATH"], "KEYCLOAK_URL": KC, "KEYCLOAK_ADMIN_TOKEN": keycloak.token},
        stdout=subprocess.PIPE,
        text=True,
    ).stdout


# Remove both flow bindings, school attributes and client mappers to exercise a realm upgrade.
keycloak = KeycloakAdmin()
admin = keycloak.request
# Check parity with the imported realm, including Keycloak's default required actions.
assert "No changes needed" in upgrade()
instances = {}
for alias in (SCHOOL, OTHER):
    path = f"/lms/identity-provider/instances/{alias}"
    old = admin(path)
    instances[path] = old.copy()
    flow_name = old.pop("postBrokerLoginFlowAlias")
    admin(path, old, "PUT")
    assert not admin(path).get("postBrokerLoginFlowAlias")
profile = admin("/lms/users/profile")
profile["attributes"] = [a for a in profile["attributes"] if a["name"] not in GROUP_ATTRIBUTES]
admin("/lms/users/profile", profile, "PUT")
flows = "/lms/authentication/flows"
flow = next(f for f in admin(flows) if f["alias"] == flow_name)
admin(flows + "/" + flow["id"], method="DELETE")
assert all(f["alias"] != flow_name for f in admin(flows))

action_path = "/lms/authentication/required-actions/CONFIGURE_TOTP"
setup = admin(action_path)
admin(action_path, {**setup, "enabled": False}, "PUT")
(web,) = admin("/lms/clients?clientId=lms-web")
models = f"/lms/clients/{web['id']}/protocol-mappers/models"
removed_mappers = [
    m for m in admin(models)
    if m["protocolMapper"] == "oidc-amr-mapper"
    or m["config"].get("claim.name", "").startswith("saml_")
]
assert len(removed_mappers) == 4
for mapper in removed_mappers:
    admin(models + "/" + mapper["id"], method="DELETE")

# A realm update that leaves out device, CIBA or PAR settings resets them. The script must not.
realm = admin("/lms")
# Keycloak works out otpSupportedApplications from the policy.
otp_policy = {key: value for key, value in realm.items() if key.startswith("otp")}
custom = {"cibaExpiresIn": "150", "parRequestUriLifespan": "90"}
admin(
    "/lms",
    {
        **realm,
        "otpPolicyDigits": 8,
        "oauth2DeviceCodeLifespan": 700,
        "oauth2DevicePollingInterval": 7,
        "attributes": {**realm["attributes"], **custom},
    },
    "PUT",
)
realm = admin("/lms")
assert realm["otpPolicyDigits"] == 8 and realm["oauth2DeviceCodeLifespan"] == 700
assert realm["attributes"].items() >= custom.items()

upgrade("--apply")
upgraded, expected = admin("/lms"), {**realm, **otp_policy}
differs = [key for key in upgraded.keys() | expected.keys() if upgraded.get(key) != expected.get(key)]
assert not differs, differs
assert admin(action_path) == setup
restored = {m["name"]: m for m in admin(models)}
for mapper in removed_mappers:
    actual = restored[mapper["name"]]
    assert actual == {**mapper, "id": actual["id"]}
    assert actual["config"]["access.token.claim"] == "true"
for path, instance in instances.items():
    assert admin(path) == instance
check_group_profile()
events = admin("/lms/admin-events")
assert "No changes needed" in upgrade("--apply")
assert admin("/lms/admin-events") == events
assert {item["identityProvider"]: item for item in admin(account + "/federated-identity")} == links

# Start without a device so voluntary OTP cannot hide a missing admin check.
credentials = account + "/credentials"
device = next(c for c in admin(credentials) if c["type"] == "otp")
admin(credentials + "/" + device["id"], method="DELETE")
learner = sign_in(expected_groups=remaining_groups)
other = sign_in(OTHER, expected_groups=OTHER_GROUPS)
assert learner.user["sub"] == other.user["sub"] == user["sub"]
check_refresh(learner, {SCHOOL: remaining_groups, OTHER: OTHER_GROUPS})
for name in remaining_groups:
    admin(memberships[name], method="DELETE")
sign_in(expected_groups=[])
assert not admin(account).get("attributes", {}).get(f"samlGroups.{SCHOOL}")
check_refresh(other, {OTHER: OTHER_GROUPS})
admin(mapping, [role])
enrolled = sign_in(admin_role=True)
assert enrolled.user["sub"] == user["sub"] and enrolled.secret
# Check the real challenge without waiting through another code interval.
_, prompt, _ = broker_login()
check_prompt(prompt)
print("Upgrade preserved both links and isolated each school on refresh. Admin OTP still applied.")
