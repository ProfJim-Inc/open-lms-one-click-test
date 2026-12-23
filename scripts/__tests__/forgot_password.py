"""The steps every forgotten-password check shares. Disposable Keycloak only."""

import re
import secrets
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlencode, urljoin

from keycloak_pages import Browser
from keycloak_sign_in import KC, SP, KeycloakAdmin, SignIn, create_user
from mail_catcher import reset_link

RESET = SP + "/login-actions/reset-credentials"
OTHER_SIGN_IN = "resetOtherSignInMessage"
ADMIN_WITHOUT_CODE = "resetAdminWithoutCodeMessage"
WORDS = Path("deploy/keycloak/themes/open-lms/login/messages/messages_en.properties")


def admin(path, *change):
    # The master realm's token lasts a minute, and waiting for a new one-time code outlasts it.
    return KeycloakAdmin().request(path, *change)


def new_password():
    return secrets.token_urlsafe(18)


def new_person(name, password):
    email = f"{name}@example.test"
    return email, create_user(admin, email, password)


def user_by(email):
    (user,) = admin("/lms/users?" + urlencode({"email": email, "exact": "true"}))
    return user["id"]


def credentials(user, kind):
    """What Keycloak itself holds for this person. A directory's own password is not that."""
    held = admin(f"/lms/users/{user}/credentials")
    return [c["id"] for c in held if c["type"] == kind and not c.get("federationLink")]


@contextmanager
def realm_with(attributes=None, **settings):
    """The realm with these settings for a while. A partial update would reset other ones."""
    before = admin("/lms")
    changed = {**before, **settings, "attributes": {**before["attributes"], **(attributes or {})}}
    admin("/lms", changed, "PUT")
    try:
        yield
    finally:
        admin("/lms", before, "PUT")


def message(key):
    """What a page says for this key. Keycloak shows the key itself while no theme has it."""
    words = re.search(rf"^{key}=(.*)$", WORDS.read_text(encoding="utf-8"), re.M)
    return words[1].strip().replace("''", "'") if words else key


def reset_page_link(page):
    links = (urljoin(KC, link) for link in page.links)
    return next((link for link in links if link.startswith(RESET)), None)


def ask_for_link(email):
    """From the sign-in page, through its own link, to the page that says a mail is coming."""
    browser = Browser()
    SignIn(browser).start()
    link = reset_page_link(browser.page)
    assert link, "the sign-in page has no link for a forgotten password"
    browser.open(link)
    assert "username" in browser.page.inputs, "expected the page that asks for the address"
    assert "password" not in browser.page.inputs, "still on the sign-in page"
    browser.submit(username=email)
    assert browser.page.status == 200, "asking for a link did not get a normal answer"
    return browser


def open_mailed_link(email):
    browser = ask_for_link(email)
    browser.open(reset_link(email))
    return browser


def choose(browser, password, again=None):
    return browser.submit(**{"password-new": password, "password-confirm": again or password})


def require_new_password_page(page):
    assert {"password-new", "password-confirm"} <= page.inputs, "expected the new password page"


def require_code_page(page):
    assert "otp" in page.inputs, "expected the page that asks for the one-time code"
    assert "password-new" not in page.inputs, "a new password could be chosen without the code"


def require_done(page):
    assert page.status == 200 and "kc-info-message" in page.says, "expected the last page"
    assert "password-new" not in page.inputs, "still on the new password page"


def require_no_way_on(page):
    assert page.inputs.isdisjoint({"password-new", "otp", "totp"}), "the reset could go on"


def require_refusal(page, key):
    require_no_way_on(page)
    expected = message(key)
    assert expected in page.says.get("kc-error-message", ""), f"expected the message {key}"
