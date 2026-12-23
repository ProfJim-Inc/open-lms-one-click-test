"""Replay documented directory requests on a fresh, disposable Compose installation."""

import json
import os
import secrets
import time
from importlib import import_module
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen
from uuid import uuid4

from keycloak_sign_in import KeycloakAdmin, create_user, sign_in

otp = import_module("admin-otp-test")
sessions = import_module("session-end-test")
API = "http://localhost:4000"
TOKENS = "/admin/scim/tokens"
SCIM = "/scim/v2"
USERS = SCIM + "/Users"
GROUPS = SCIM + "/Groups"
USER = "urn:ietf:params:scim:schemas:core:2.0:User"
GROUP = "urn:ietf:params:scim:schemas:core:2.0:Group"
PATCH = "urn:ietf:params:scim:api:messages:2.0:PatchOp"
PAGING = {"startIndex": 1, "count": 100}


def api(token, path, method="GET", body=None, expected=200):
    media = "application/scim+json" if path.startswith(SCIM) else "application/json"
    headers = {"Content-Type": media}
    if token is not None:
        headers["Authorization"] = "Bearer " + token
    request = Request(
        API + path,
        method=method,
        headers=headers,
        data=json.dumps(body).encode() if body is not None else None,
    )
    try:
        response = urlopen(request, timeout=30)
    except HTTPError as error:
        response = error
    with response:
        # In particular, never dump the token issuance response or request headers.
        assert response.status == expected, (
            f"{method} {path} returned {response.status}, expected {expected}"
        )
        return json.load(response) if expected != 204 else None


def first_admin(admin):
    email = os.environ["BOOTSTRAP_ADMIN_EMAIL"]
    password = secrets.token_urlsafe(24)
    subject = create_user(admin, email, password)
    admin(f"/lms/users/{subject}/role-mappings/realm", [admin("/lms/roles/lms-admin")])
    session, setup = sign_in(email, password)
    secret = setup.fields["totpSecret"]
    started = int(time.time())
    used = otp.totp(secret, started)
    session.exchange(session.submit(setup, totp=used, userLabel="CI"))
    # Enrolment alone carries no OTP evidence. Sign in again using a new code.
    session, challenge = sign_in(email, password)
    otp.require_challenge(challenge)
    token = session.exchange(session.submit(challenge, otp=otp.fresh_code(secret, started, used)))
    otp.check_token(token, subject, otp=True)
    assert "platform.manage" in api(token, "/me")["permissions"]
    return token


def filtered(path, attribute, value, **params):
    query = {"filter": f"{attribute} eq {json.dumps(value)}", **params}
    return path + "?" + urlencode(query, quote_via=quote)


def resources(page, count):
    assert page["schemas"] == ["urn:ietf:params:scim:api:messages:2.0:ListResponse"]
    assert isinstance(page["Resources"], list)
    assert page["totalResults"] == len(page["Resources"]) == count, "unexpected SCIM result count"
    return page["Resources"]


def provision(token, collection, body, replay, **params):
    key = "userName" if collection == USERS else "displayName"
    path = filtered(collection, key, body[key], **params)
    matches = resources(api(token, path), 1 if replay else 0)
    row = matches[0] if replay else api(token, collection, "POST", body, 201)
    assert row[key] == body[key] and row["id"]
    if "externalId" in body:
        assert row["externalId"] == body["externalId"]
    return row["id"]


def patch(token, path, *operations):
    return api(token, path, "PATCH", {"schemas": [PATCH], "Operations": operations})


def require_members(page, ids):
    assert page["nextCursor"] is None
    assert sorted(row["id"] for row in page["items"]) == sorted(ids), "wrong LMS group members"
    assert all(row["sources"] == ["scim"] for row in page["items"])


# https://learn.microsoft.com/en-us/entra/identity/app-provisioning/use-scim-to-provision-users-and-groups
# https://learn.microsoft.com/en-us/entra/identity/app-provisioning/application-provisioning-config-problem-scim-compatibility
# Use the documented behaviour without the compliance flag (capitalised ops and string flags).
def entra_active(token, user, active):
    operation = {"op": "Replace", "path": "active", "value": str(active)}
    return patch(token, USERS + "/" + user["id"], operation)


def entra_sync(token, admin, replay):
    resources(api(token, filtered(USERS, "userName", str(uuid4()))), 0)
    ids = []
    for given, external in [
        ("Ari", "90aff668-72a9-41a4-8784-c7ca8664b95e"),
        ("Sam", "0d17a34b-8a05-45bc-bc72-957ff264c912"),
    ]:
        email = given.lower() + "@example.test"
        body = {
            "schemas": [USER, "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User"],
            "externalId": external,
            "userName": "Test_User_" + external,
            "active": True,
            "emails": [{"primary": True, "type": "work", "value": email}],
            "meta": {"resourceType": "User"},
            "name": {"givenName": given, "familyName": "Reader"},
            "roles": [],
        }
        person = provision(token, USERS, body, replay)
        ids.append(person)
        path = USERS + "/" + person
        name = given + " North"
        patch(
            token,
            path,
            {"op": "Add", "path": "name.formatted", "value": name},
            {"op": "Replace", "path": "displayName", "value": name},
        )
        saved = api(token, path)
        assert saved["id"] == person
        assert saved["name"]["formatted"] == saved["displayName"] == name
        assert saved["emails"][0]["value"] == email and saved["active"] is True

    group_body = {
        "schemas": [
            GROUP,
            "http://schemas.microsoft.com/2006/11/ResourceManagement/ADSCIM/2.0/Group",
        ],
        "externalId": "7612ca84-d320-4f90-ae3d-8cedae701b6b",
        "displayName": "Entra readers",
        "meta": {"resourceType": "Group"},
    }
    group = provision(token, GROUPS, group_body, replay, excludedAttributes="members")
    # On a resync, push the current roster. Do not transiently re-add the former member.
    added = ids[:1] if replay else ids
    for op, targets, expected in [("Add", added, added), ("Remove", ids[1:], ids[:1])]:
        refs = [{"$ref": None, "value": person} for person in targets]
        patch(token, GROUPS + "/" + group, {"op": op, "path": "members", "value": refs})
        require_members(api(admin, f"/groups/{group}/members"), expected)
    return api(token, USERS + "/" + ids[0])


# https://developer.okta.com/docs/api/openapi/okta-scim/guides/scim-20/
# Custom App Integration Wizard clients GET before PUT, including for deactivation.
def okta_active(token, user, active):
    path = USERS + "/" + user["id"]
    return api(token, path, "PUT", api(token, path) | {"active": active, "groups": []})


def okta_sync(token, admin, replay):
    email = "jo@example.test"
    body = {
        "schemas": [USER],
        "userName": email,
        "name": {"givenName": "Jo", "familyName": "Reader"},
        "emails": [{"primary": True, "value": email, "type": "work"}],
        "displayName": "Jo Reader",
        "locale": "en-US",
        "externalId": "00u00000000000000001",
        "groups": [],
        "password": "unused-placeholder",
        "active": True,
    }
    person = provision(token, USERS, body, replay, **PAGING)
    path = USERS + "/" + person
    current = api(token, path)
    assert "password" not in current
    profile = current | {
        "name": {"givenName": "Jo", "familyName": "West"},
        "displayName": "Jo West",
        "groups": [],
    }
    api(token, path, "PUT", profile)
    saved = api(token, path)
    assert saved["id"] == person
    assert saved["displayName"] == "Jo West" and saved["name"]["familyName"] == "West"
    assert saved["emails"][0]["value"] == email and saved["active"] is True

    group_body = {"schemas": [GROUP], "displayName": "Okta readers", "members": []}
    group = provision(token, GROUPS, group_body, replay, **PAGING)
    members = [{"value": person, "display": email}]
    api(token, GROUPS + "/" + group, "PUT", group_body | {"members": members})
    require_members(api(admin, f"/groups/{group}/members"), [person])
    return saved


def require_identity(me, user):
    assert me["id"] == user["id"], "sign-in did not link the provisioned person"
    assert me["email"] == user["emails"][0]["value"]
    assert me["displayName"] == user["displayName"], "lost the synced name"


def require_deactivated(token):
    assert api(token, "/me", expected=403)["error"]["code"] == "deactivated"


def check_access(admin, token, user, set_active):
    email = user["emails"][0]["value"]
    password = secrets.token_urlsafe(24)
    create_user(admin, email, password)  # Keycloak supplies a different name, Test User.

    def login():
        session, result = sign_in(email, password)
        return session.exchange(result)

    original = login()
    expiry = sessions.access_expiry(original, admin("/lms")["accessTokenLifespan"])
    require_identity(api(original, "/me"), user)
    assert set_active(token, user, False)["active"] is False
    require_deactivated(original)
    assert time.time() < expiry, "missed the pre-expiry check"
    fresh = login()
    assert fresh != original
    require_deactivated(fresh)
    assert set_active(token, user, True)["active"] is True
    require_identity(api(login(), "/me"), user)


def snapshot(token, admin):
    # This fresh installation has just the first admin and three directory users.
    people = api(admin, "/people")
    groups = api(admin, "/groups")
    assert people["nextCursor"] is groups["nextCursor"] is None
    assert len(people["items"]) == 4 and len(groups["items"]) == 2
    return (
        resources(api(token, USERS), 4),
        resources(api(token, GROUPS), 2),
        people,
        groups,
        [api(admin, f"/groups/{g['id']}/members") for g in groups["items"]],
    )


def main():
    keycloak = KeycloakAdmin().request
    admin = first_admin(keycloak)
    entra = api(admin, TOKENS, "POST", {"label": "Entra replay"}, 201)
    okta = api(admin, TOKENS, "POST", {"label": "Okta replay"}, 201)
    for issued in [entra, okta]:
        assert api(issued["token"], SCIM + "/ServiceProviderConfig")["patch"]["supported"] is True
    print("First admin signed in with OTP and issued both directory credentials.")

    for sync, change, issued in [(entra_sync, entra_active, entra), (okta_sync, okta_active, okta)]:
        user = sync(issued["token"], admin, replay=False)
        check_access(keycloak, issued["token"], user, change)
        print(f"{issued['label']} linked the synced account, denied access and restored it.")

    before = snapshot(okta["token"], admin)
    entra_sync(entra["token"], admin, replay=True)
    okta_sync(okta["token"], admin, replay=True)
    assert snapshot(okta["token"], admin) == before, "resync changed directory or LMS state"
    print("Repeating the sync preserved all people, groups, versions and memberships.")

    api(admin, TOKENS + "/" + entra["id"], "DELETE", expected=204)
    wrong = "scim_" + okta["id"] + "." + secrets.token_urlsafe(32)
    for refused in [None, wrong, entra["token"]]:
        body = {"schemas": [USER], "userName": "refused@example.test", "active": True}
        error = api(refused, USERS, "POST", body, 401)
        assert error["status"] == "401"
        assert snapshot(okta["token"], admin) == before, "refused write changed state"
    print("Missing, wrong and revoked credentials could not create a user.")


if __name__ == "__main__":
    main()
