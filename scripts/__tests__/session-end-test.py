"""Time real lms-web sessions against a fresh, disposable one-click install."""

import base64
import json
import os
import secrets
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from keycloak_sign_in import (
    CLIENT,
    OIDC,
    KeycloakAdmin,
    SignIn,
    create_user,
    request_tokens,
    require_login,
    sign_in,
)

# Minimums in apply-session-length.sh. Keycloak 26.8 with persistent sessions
# has no idle grace. Allow a few seconds for second-resolution timestamps.
IDLE = 300
MAXIMUM = 900
ACCESS = 60
MARGIN = 5


def begin(admin, email):
    password = secrets.token_urlsafe(24)
    subject = create_user(admin, email, password)
    browser, result = sign_in(email, password)
    return subject, browser, browser.exchange_tokens(result)


def refresh(token):
    result = request_tokens(
        OIDC, client_id=CLIENT["client_id"], grant_type="refresh_token", refresh_token=token
    )
    assert result["access_token"] and result["refresh_token"]
    return result["refresh_token"]


def require_refused(token):
    try:
        refresh(token)
    except HTTPError as error:
        with error:
            assert error.code == 400 and json.load(error)["error"] == "invalid_grant", (
                "expected HTTP 400 invalid_grant"
            )
        return
    raise AssertionError("refresh succeeded after the session ended")


def require_ended(browser, token):
    require_refused(token)
    require_login(SignIn(browser.session).start())


def access_expiry(token, lifespan):
    # The API independently checks the signature, issuer and audience.
    payload = token.split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    assert claims["exp"] - claims["iat"] == lifespan, "unexpected access token lifetime"
    return claims["exp"]


def check_api(token, email):
    request = Request("http://localhost:4000/me", headers={"Authorization": "Bearer " + token})
    try:
        response = urlopen(request)
    except HTTPError as error:
        response = error
    with response:
        expected = 401 if email is None else 200
        assert response.status == expected, f"/me returned {response.status}, expected {expected}"
        if email is None:
            assert json.load(response)["error"]["code"] == "unauthenticated"
        else:
            assert json.load(response)["email"] == email


def check_access(admin, lifespan):
    # A normal idle interval exceeds a token lifetime. End a separate session
    # immediately so the very same JWT can be exercised on both sides of logout.
    email = os.environ["BOOTSTRAP_ADMIN_EMAIL"]
    subject, browser, tokens = begin(admin, email)
    token = tokens["access_token"]
    expiry = access_expiry(token, lifespan)
    check_api(token, email)
    admin(f"/lms/users/{subject}/logout", method="POST")
    require_ended(browser, tokens["refresh_token"])
    time.sleep(max(0, expiry - MARGIN - time.time()))
    check_api(token, email)
    assert time.time() < expiry, "missed the pre-expiry API check"
    # apps/api/src/auth/token.ts allows five seconds of clock skew.
    time.sleep(max(0, expiry + 5 + 1 - time.time()))
    check_api(token, None)
    print("The API accepted the issued token after logout and refused it after expiry.")


def wait_until(deadline):
    time.sleep(max(0, deadline - time.monotonic()))
    assert time.monotonic() < deadline + MARGIN, "missed a session timing check"


def main():
    admin = KeycloakAdmin().request
    realm = admin("/lms")
    assert realm["ssoSessionIdleTimeout"] == IDLE
    assert realm["ssoSessionMaxLifespan"] == MAXIMUM
    assert realm["accessTokenLifespan"] == ACCESS

    # Interleave the checks on one timeline. Only refreshes touch the control
    # session between password sign-in and the absolute maximum.
    _, active, active_tokens = begin(admin, "active@example.test")
    started = time.monotonic()
    current = active_tokens["refresh_token"]
    _, idle, idle_tokens = begin(admin, "idle@example.test")
    idle_started = time.monotonic()
    check_access(admin, realm["accessTokenLifespan"])

    wait_until(started + IDLE // 2)
    current = refresh(current)
    wait_until(idle_started + IDLE - 10)
    refresh(idle_tokens["refresh_token"])
    again = SignIn(idle.session)
    idle_tokens = again.exchange_tokens(again.start())
    assert idle_tokens["access_token"] and idle_tokens["refresh_token"]
    # Both probes count as activity. Leave the browser and the latest grant
    # completely untouched for a full idle interval from this point.
    last_activity = time.monotonic()
    print("Refresh and passwordless browser sign-in worked just before idle expiry.")

    current = refresh(current)
    wait_until(last_activity + IDLE // 2)
    current = refresh(current)
    wait_until(last_activity + IDLE + MARGIN)
    require_ended(idle, idle_tokens["refresh_token"])
    current = refresh(current)
    print("The idle session ended. Refresh alone kept the control signed in.")

    wait_until(started + MAXIMUM - IDLE // 2)
    current = refresh(current)
    wait_until(started + MAXIMUM - 10)
    current = refresh(current)
    wait_until(started + MAXIMUM + MARGIN)
    require_ended(active, current)
    print("The maximum ended the active session despite a recent refresh.")


if __name__ == "__main__":
    main()
