"""Exercise admin two-step sign-in on a fresh, disposable Compose stack only."""

import base64
import json
import os
import secrets
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from keycloak_sign_in import (
    OIDC,
    PERIOD,
    SP,
    KeycloakAdmin,
    SignIn,
    access_token,
    create_user,
    sign_in,
    totp,
)

API = "http://localhost:4000"
ADMIN_ROUTE = "/admin/scim/tokens"
LEARNER = "otp-learner@example.test"


def fresh_code(secret, started, used):
    # Separate the two failures as well, to avoid Keycloak's quick-login lockout.
    now = time.time()
    while True:
        next_step = started - started % PERIOD + PERIOD
        time.sleep(max(2, next_step + 1 - now))
        now = time.time()
        code = totp(secret, now)
        # A realm from before the one-step grace refuses a code that changes on its way there.
        # Two steps can also produce the same six digits.
        if code != used and now % PERIOD < PERIOD - 10:
            return code
        started = now


def password_token(admin, email, password):
    # Request this before enrolment, when the direct grant still accepts just a password.
    # Only the disposable client has direct grants. Keep lms-web PKCE-only.
    admin(
        "/lms/clients",
        {
            "clientId": "otp-test",
            "protocol": "openid-connect",
            "publicClient": True,
            "standardFlowEnabled": False,
            "directAccessGrantsEnabled": True,
            "protocolMappers": [
                {
                    "name": "LMS audience",
                    "protocol": "openid-connect",
                    "protocolMapper": "oidc-audience-mapper",
                    "config": {"included.client.audience": "lms-web", "access.token.claim": "true"},
                }
            ],
        },
    )
    return access_token(
        OIDC,
        client_id="otp-test",
        grant_type="password",
        username=email,
        password=password,
        scope="openid email profile",
    )


def check_token(token, subject, *, otp):
    # Inspect the claim here. The API independently verifies the signature and audience.
    payload = token.split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    assert claims["sub"] == subject
    methods = claims.get("amr", [])
    assert isinstance(methods, list) and ("otp" in methods) == otp, "unexpected OTP evidence"


def api(token, path, expected, data=None, method=None):
    request = Request(
        API + path,
        method=method,
        headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
        data=json.dumps(data).encode() if data is not None else None,
    )
    try:
        response = urlopen(request)
    except HTTPError as error:
        response = error
    with response:
        assert response.status == expected, f"{path} returned {response.status}, expected {expected}"
        result = json.load(response)
        if expected == 403:
            assert result["error"]["code"] == "forbidden", "expected a permission denial"
        return result


def check_held_back(token, kind):
    me = api(token, "/me", 200)
    assert me.get("adminNeedsCode") == kind, "unexpected reason for the missing admin role"
    assert (kind is None) == ("it_admin" in me["roles"])


def sign_in_again(browser):
    """What the web's admin area does: a new sign-in in a browser that is already signed in."""
    again = SignIn(browser.session)
    return again, again.start()


def require_challenge(form):
    assert "code" not in form.inputs, "authorization code issued without a valid OTP"
    assert form.action and form.action.startswith(SP + "/login-actions/authenticate")
    assert "otp" in form.inputs, "expected the OTP challenge"


def main():
    email = os.environ["BOOTSTRAP_ADMIN_EMAIL"]
    password = secrets.token_urlsafe(24)
    admin = KeycloakAdmin().request
    subject = create_user(admin, email, password)
    admin(f"/lms/users/{subject}/role-mappings/realm", [admin("/lms/roles/lms-admin")])
    weak = password_token(admin, email, password)
    check_token(weak, subject, otp=False)
    learner_password = secrets.token_urlsafe(24)
    learner_id = create_user(admin, LEARNER, learner_password)

    session, setup = sign_in(email, password)
    assert "code" not in setup.inputs, "password alone issued an authorization code"
    assert setup.action and setup.action.startswith(SP + "/login-actions/required-action")
    assert "totp" in setup.inputs and setup.fields.get("totpSecret"), "expected OTP setup"
    secret = setup.fields["totpSecret"]

    # Leave enough time to replay the enrolment code while it would still be valid.
    remaining = PERIOD - time.time() % PERIOD
    if remaining < 10:
        time.sleep(remaining + 1)
    started = int(time.time())
    used = totp(secret, started)
    enrolled = session.exchange(session.submit(setup, totp=used, userLabel="CI"))
    # Configure OTP is a required action, not a successful OTP login (docs/deploy.md).
    check_token(enrolled, subject, otp=False)
    api(enrolled, ADMIN_ROUTE, 403)
    check_held_back(enrolled, "local")
    print("The first admin had to enrol. Enrolment alone did not grant admin access.")
    # Only an email was stored for the first admin, so this name can only be the token's.
    assert api(enrolled, "/me", 200)["displayName"] == "Test User", "expected the Keycloak name"
    print("The first admin got their name from Keycloak.")
    first = session

    session, challenge = sign_in(email, password)
    require_challenge(challenge)
    challenge = session.submit(challenge, otp=used)
    require_challenge(challenge)
    assert int(time.time()) // PERIOD == started // PERIOD, "missed the replay window"

    # A person can finish typing just after the code changes, so use the previous step's code.
    time.sleep(max(0, (started // PERIOD + 2) * PERIOD + 1 - time.time()))
    right = totp(secret, time.time() - PERIOD)
    # Exclude the adjacent steps Keycloak accepts for clock skew.
    now = int(time.time())
    valid = {totp(secret, now + step * PERIOD) for step in (-1, 0, 1)}
    wrong = next(f"{n:06}" for n in range(4) if f"{n:06}" not in valid)
    challenge = session.submit(challenge, otp=wrong)
    require_challenge(challenge)
    strong = session.exchange(session.submit(challenge, otp=right))
    check_token(strong, subject, otp=True)
    api(strong, ADMIN_ROUTE, 200)
    check_held_back(strong, None)
    print("Reused and wrong codes were refused. A code that had just changed granted IT admin access.")

    # The browser is still signed in, so only the password may be skipped.
    require_challenge(SignIn(session.session).start())
    print("A second sign-in in the same browser asked for the code again.")

    # The browser that enrolled never entered a code as a sign-in. The web sends it here once.
    again, challenge = sign_in_again(first)
    require_challenge(challenge)
    code = fresh_code(secret, int(time.time()), right)
    upgraded = again.exchange(again.submit(challenge, otp=code))
    check_token(upgraded, subject, otp=True)
    api(upgraded, ADMIN_ROUTE, 200)
    check_held_back(upgraded, None)
    print("After enrolment, a new sign-in in the same browser asked only for a code and granted admin access.")

    api(weak, ADMIN_ROUTE, 403)
    print("The same admin's password-only token was refused.")

    # Register a real learner so an unrelated not_registered response cannot pass this check.
    person = api(strong, "/people", 201, {"email": LEARNER, "displayName": "Test Learner"})
    session, result = sign_in(LEARNER, learner_password)
    learner = session.exchange(result)
    check_token(learner, learner_id, otp=False)
    api(learner, ADMIN_ROUTE, 403)
    assert "adminNeedsCode" not in api(learner, "/me", 200)
    print("A learner signed in with only a password and had no admin access.")

    # Keycloak knows nothing of a role given in the LMS, so it asks this person for no code.
    api(strong, f"/people/{person['id']}/roles/it_admin", 200, method="PUT")
    session, result = sign_in(LEARNER, learner_password)
    promoted = session.exchange(result)
    check_token(promoted, learner_id, otp=False)
    api(promoted, ADMIN_ROUTE, 403)
    check_held_back(promoted, "local")
    print("An admin made in the LMS was refused, and /me said that a one-time code is missing.")

    # The web's one new sign-in changes nothing for them: no code is asked, so none is proved.
    again, result = sign_in_again(session)
    unchanged = again.exchange(result)
    check_token(unchanged, learner_id, otp=False)
    api(unchanged, ADMIN_ROUTE, 403)
    check_held_back(unchanged, "local")
    print("Without lms-admin, a new sign-in in the same browser asked for no code and changed nothing.")


if __name__ == "__main__":
    main()
