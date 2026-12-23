"""Create accounts with scripts/first-admin.sh and walk each first sign-in.

Use only on a fresh, disposable Compose stack. The accounts are deleted afterwards, and the API
never sees its tokens, so admin-otp-test.py can run next with the same address.
"""

import base64
import json
import os
import re
import secrets
import subprocess
import time

from keycloak_sign_in import KeycloakAdmin, sign_in, totp

COMMAND = ["bash", "scripts/first-admin.sh"]


def run(*args):
    return subprocess.run([*COMMAND, *args], capture_output=True, text=True, timeout=120)


def printed(output, label):
    return re.search(rf"^ +{label}: +(\S+)$", output, re.MULTILINE)[1]


def first_sign_in(email, temporary, chosen, steps):
    session, page = sign_in(email, temporary)
    seen = []
    # Keycloak decides the order of these pages, so answer each one by its fields.
    while "code" not in page.inputs:
        assert len(seen) < 3, f"expected to be signed in after {seen}"
        if "totp" in page.inputs:
            seen.append("authenticator")
            code = totp(page.fields["totpSecret"], time.time())
            page = session.submit(page, totp=code, userLabel="CI")
        elif "password-new" in page.inputs:
            seen.append("password")
            page = session.submit(page, **{"password-new": chosen, "password-confirm": chosen})
        else:
            assert {"firstName", "lastName"} <= page.inputs, "unexpected sign-in page"
            assert "Please specify this field" not in page.text, "fields marked before any typing"
            seen.append("name")
            page = session.submit(page, email=email, firstName="Test", lastName="User")
    assert sorted(seen) == steps, seen
    payload = session.exchange(page).split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))


def check(email, args, address, steps):
    """Create the account, sign in for the first time, then try to create it again."""
    created = run(*args)
    assert created.returncode == 0, created.stderr
    assert printed(created.stdout, "Address") == address
    assert printed(created.stdout, "Email") == email
    temporary = printed(created.stdout, "Temporary password")

    claims = first_sign_in(email, temporary, secrets.token_urlsafe(24), steps)
    assert claims["email"] == email and claims["email_verified"] is True
    assert claims["name"] == "Test User"

    admin = KeycloakAdmin().request
    (user,) = admin("/lms/users?exact=true&username=" + email)
    path = f"/lms/users/{user['id']}"
    roles = [role["name"] for role in admin(path + "/role-mappings/realm")]
    assert ("lms-admin" in roles) == ("authenticator" in steps), roles
    before = admin(path), admin(path + "/credentials")
    again = run(*args)
    assert again.returncode == 1 and "already exists" in again.stderr, again.stderr
    assert "Temporary password" not in again.stdout
    assert before == (admin(path), admin(path + "/credentials"))
    admin(path, method="DELETE")
    print(f"{' '.join(args) or 'First admin'}: created, signed in ({', '.join(steps)}), then refused.")


def main():
    web = "http://localhost:3000"
    person = ["name", "password"]
    # Only an install that asks admins for a one-time code has them set one up.
    admin = ["authenticator", *person] if os.environ.get("REQUIRE_ADMIN_MFA") != "false" else person
    check(os.environ["BOOTSTRAP_ADMIN_EMAIL"], [], web + "/admin", admin)
    check("person@example.org", ["person@example.org"], web + "/", person)
    check("author@example.org", ["author@example.org", "--admin"], web + "/", admin)

    for args in (
        ["--admin"],
        ["not-an-address"],
        ["müller@example.org"],
        ["a@example.org", "b@example.org"],
        ["a@example.org", "--admin", "x"],
    ):
        refused = run(*args)
        assert refused.returncode == 1 and "Usage" in refused.stderr, (args, refused.stderr)
    assert KeycloakAdmin().request("/lms/users?email=a@example.org") == []
    print("Wrong arguments were refused.")


if __name__ == "__main__":
    main()
