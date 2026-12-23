"""Create and verify disposable accounts for Compose upgrade and restore CI."""

import base64
import json
import os
import runpy
import secrets
import sys
import time
from pathlib import Path
from urllib.error import HTTPError

import keycloak_sign_in as kc

# Reuse the admin OTP test's enrollment flow and RFC 6238 implementation.
otp = runpy.run_path(str(Path(__file__).with_name("admin-otp-test.py")))
email = "upgrade@example.test"
kc.KC = os.environ.get("TEST_KEYCLOAK_URL", kc.KC)
admin = kc.KeycloakAdmin().request
action, filename = sys.argv[1:]
path = Path(filename)
school = "/lms/identity-provider/instances/upgrade-school/mappers"
template = "${ATTRIBUTE.urn:oid:0.9.2342.19200300.100.1.1}"


def group_ids(subject):
    return [group["id"] for group in admin(f"/lms/users/{subject}/groups")]


def create_lookalikes(subject):
    """Two settings an export and import can change without an error."""
    # Trainers inside Region, and a separate group whose own name is Region/Trainers.
    admin("/lms/groups", {"name": "Region"})
    region = admin("/lms/groups?search=Region&exact=true")[0]["id"]
    admin(f"/lms/groups/{region}/children", {"name": "Trainers"})
    admin("/lms/groups", {"name": "Region/Trainers"})
    group = next(g for g in admin("/lms/groups") if g["name"] == "Region/Trainers")["id"]
    admin(f"/lms/users/{subject}/groups/{group}", method="PUT")
    # Keycloak's import reads ${name:default} as a placeholder and keeps only the default.
    admin(
        "/lms/identity-provider/instances",
        {
            "alias": "upgrade-school",
            "providerId": "saml",
            "enabled": False,
            "config": {"singleSignOnServiceUrl": "https://idp.example.test/sso"},
        },
    )
    admin(
        school,
        {
            "name": "username",
            "identityProviderAlias": "upgrade-school",
            "identityProviderMapper": "saml-username-idp-mapper",
            "config": {"syncMode": "INHERIT", "target": "LOCAL", "template": template},
        },
    )
    return group


def check(account):
    subject = account["id"]
    user = admin(f"/lms/users/{subject}")
    assert user["id"] == subject and user["username"] == email
    fields = {}
    if "secret" in account:
        assert admin("/upgrade-extra")["id"] == account["extra_realm"]
        credentials = admin(f"/lms/users/{subject}/credentials")
        assert any(c["type"] == "otp" for c in credentials)
        assert group_ids(subject) == [account["group"]]
        (mapper,) = admin(school)
        assert mapper["config"]["template"] == template
        # Do not replay an enrollment code or a previous sign-in code.
        fields["totp"] = otp["fresh_code"](account["secret"], account["time"], account["used"])
        account.update(time=int(time.time()), used=fields["totp"])
    # admin-cli access tokens are lightweight and carry no user ID. The ID token always does.
    tokens = kc.request_tokens(
        kc.KC + "/realms/lms/protocol/openid-connect",
        grant_type="password",
        client_id="admin-cli",
        scope="openid",
        username=email,
        password=account["password"],
        **fields,
    )
    claims = json.loads(base64.urlsafe_b64decode(tokens["id_token"].split(".")[1] + "==="))
    assert claims["sub"] == subject


if action in ("create", "enroll"):
    password = secrets.token_urlsafe(24)
    subject = kc.create_user(admin, email, password)
    account = {"id": subject, "password": password}
    check(account)
    if action == "enroll":
        admin("", {"realm": "upgrade-extra", "enabled": True})
        account["extra_realm"] = admin("/upgrade-extra")["id"]
        admin(f"/lms/users/{subject}/role-mappings/realm", [admin("/lms/roles/lms-admin")])
        session, setup = kc.sign_in(email, password)
        secret = setup.fields["totpSecret"]
        now = int(time.time())
        code = otp["totp"](secret, now)
        session.exchange(session.submit(setup, totp=code, userLabel="CI"))
        admin = kc.KeycloakAdmin().request
        account.update(secret=secret, time=now, used=code, group=create_lookalikes(subject))
        check(account)
    os.umask(0o077)
    with path.open("x") as output:
        json.dump(account, output)
elif action == "check":
    account = json.loads(path.read_text())
    check(account)
    path.write_text(json.dumps(account))
elif action == "delete":
    subject = json.loads(path.read_text())["id"]
    admin(f"/lms/users/{subject}", method="DELETE")
    try:
        admin(f"/lms/users/{subject}")
    except HTTPError as error:
        assert error.code == 404
    else:
        raise AssertionError("user still exists")
else:
    raise ValueError("unknown action")
