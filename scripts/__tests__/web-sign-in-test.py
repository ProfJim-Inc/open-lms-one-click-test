"""Sign in, stay signed in and sign out through the web app, on a disposable Compose stack only."""

import os
import time
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener

from keycloak_sign_in import (
    OIDC,
    Form,
    LocalhostPolicy,
    SignIn,
    form_data,
    request_tokens,
    require_login,
    totp,
)

WEB = os.environ.get("TEST_WEB_URL", "http://localhost:3000")
PAGE = WEB + "/admin/people"
STATIC_PAGE = WEB + "/admin/setup"
SIGNED_IN = "Your people"
SIGNED_OUT = "You are signed out"
START = WEB + "/auth/sign-in?returnTo=/admin/people"


def main():
    jar = CookieJar(LocalhostPolicy())
    browser = build_opener(HTTPCookieProcessor(jar))
    person = SignIn(browser)

    def cookie(name):
        return next((c for c in jar if c.name == name), None)

    def body(address=PAGE):
        with browser.open(address) as page:
            return page.read().decode()

    assert SIGNED_OUT in body(), "expected the signed-out page first"

    login = Form(browser.open(START))
    require_login(login)
    # lms-admin has to set up an authenticator before the first sign-in finishes.
    setup = person.submit(
        login,
        username=os.environ["BOOTSTRAP_ADMIN_EMAIL"],
        password=os.environ["ADMIN_PASSWORD"],
    )
    code = totp(setup.fields["totpSecret"], time.time())
    with browser.open(
        setup.action,
        form_data(**(setup.fields | {"totp": code, "userLabel": "CI"})),
    ) as page:
        assert page.url == PAGE, f"sign-in ended at {page.url}"
        assert SIGNED_IN in page.read().decode(), "the page after sign-in is not signed in"
    for name in ("lms_access_token", "lms_refresh_token"):
        assert cookie(name).has_nonstandard_attr("HttpOnly"), f"{name} is readable by scripts"
    print("Signed in through the web app.")

    old = cookie("lms_access_token")
    jar.clear(old.domain, old.path, old.name)  # what the browser does when it runs out
    assert SIGNED_IN in body(), "the sign-in was not renewed"
    assert cookie("lms_access_token").value != old.value, "expected a new access token"
    print("Renewed without signing in again.")

    # A static page: a shared cache may keep it, but never together with someone's tokens.
    with build_opener().open(STATIC_PAGE) as page:
        print("Signed out, the static page says:", page.headers["Cache-Control"])
    old = cookie("lms_access_token")
    jar.clear(old.domain, old.path, old.name)
    with browser.open(STATIC_PAGE) as page:
        assert page.headers["Cache-Control"] == "private, no-store", page.headers["Cache-Control"]
    assert cookie("lms_access_token").value != old.value, "expected a new access token"
    lengths = [len(cookie(name).value) for name in ("lms_access_token", "lms_refresh_token")]
    print("An answer with new tokens is not kept. Their lengths:", lengths)

    refresh = cookie("lms_refresh_token").value
    leave = Request(
        WEB + "/auth/sign-out", b"", {"Sec-Fetch-Site": "same-origin", "Origin": WEB}
    )
    with browser.open(leave) as page:
        assert page.url == WEB + "/", f"sign-out ended at {page.url}"
    assert cookie("lms_access_token") is None and cookie("lms_refresh_token") is None
    assert SIGNED_OUT in body(), "still signed in after signing out"
    try:
        request_tokens(OIDC, client_id="lms-web", grant_type="refresh_token", refresh_token=refresh)
        raise AssertionError("the old sign-in still works in Keycloak")
    except HTTPError as error:
        assert error.code == 400
    require_login(Form(browser.open(START)))
    print("Signed out of the web app and Keycloak.")


if __name__ == "__main__":
    main()
