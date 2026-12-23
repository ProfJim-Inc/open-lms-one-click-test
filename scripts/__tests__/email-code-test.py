"""Signs people in with an emailed code on a disposable Keycloak that has our add-on."""

import os
import re
import secrets
import time
from importlib import import_module
from urllib.parse import urlencode
from urllib.request import urlopen

from keycloak_pages import Browser, enter_password, require_signed_in, run
from keycloak_sign_in import KC, KeycloakAdmin, SignIn, create_user, totp
from mail_catcher import _get, mails_to

fresh_code = import_module("admin-otp-test").fresh_code

CODE = re.compile(r"\b(\d{6})\b")
GOOGLE = {
    "alias": "google",
    "providerId": "google",
    "enabled": True,
    "displayName": "Google",
    "postBrokerLoginFlowAlias": "LMS after SSO",
    "config": {"clientId": "test", "clientSecret": "test"},
}
admin = KeycloakAdmin().request


def realm(**changes):
    admin("/lms", changes, "PUT")


def person(name, **changes):
    email, password = f"{name}-{secrets.token_hex(3)}@example.test", secrets.token_hex(12)
    user = create_user(admin, email, password)
    if changes:
        admin(f"/lms/users/{user}", changes, "PUT")
    return email, password, user


def ask(email=None):
    browser = Browser()
    attempt = SignIn(browser)
    attempt.start(**({"login_hint": email} if email else {}))
    return browser, attempt


def code_for(email, count=1):
    until = time.time() + 20
    while len(mails := mails_to(email)) < count:
        assert time.time() < until, f"expected {count} mails, found {len(mails)}"
        time.sleep(0.3)
    return CODE.search(_get("/message/" + mails[0])["Text"]).group(1)


def wrong(code, step=1):
    return f"{(int(code) + step) % 1_000_000:06d}"


def said(browser):
    return " ".join(browser.page.says.values())


def require_no_mail(email):
    time.sleep(2)
    assert not mails_to(email), "a code was mailed"


def the_code_signs_in():
    """the emailed code signs a person in, also with a space in it, and only once"""
    email, _, _ = person("code")
    browser, attempt = ask(email)
    code = code_for(email)
    other, _ = ask()
    other.submit(code=code)
    assert "email" in other.page.inputs, "the code worked in a browser that did not ask for it"
    browser.submit(code="12")
    assert "Enter the 6 digits" in said(browser)
    require_signed_in(attempt, browser.submit(code=f"{code[:3]} {code[3:]}"))
    assert len(mails_to(email)) == 1, "more than one mail was sent"


def a_new_code_ends_the_old_one():
    """a new code ends the one before it"""
    email, _, _ = person("again")
    browser, attempt = ask(email)
    old = code_for(email)
    browser.submit(resend="1")
    new = code_for(email, 2)
    if new != old:
        browser.submit(code=old)
        assert "isn't right" in said(browser)
    require_signed_in(attempt, browser.submit(code=new))


def guessing_is_limited():
    """after five wrong codes the right one is refused, and only five codes are mailed"""
    email, _, _ = person("guess")
    browser, _ = ask(email)
    code = code_for(email)
    for step in range(1, 6):
        browser.submit(code=wrong(code, step))
    browser.submit(code=code)
    assert "Too many tries" in said(browser)
    for _ in range(6):
        browser.submit(resend="1")
    assert "several codes" in said(browser)
    code_for(email, 5)
    time.sleep(2)
    assert len(mails_to(email)) == 5


def wrong_codes_lock_the_account():
    """wrong codes count like wrong passwords, and a locked account gets no mail"""
    email, _, _ = person("lock")
    realm(failureFactor=3)
    try:
        browser, _ = ask(email)
        code = code_for(email)
        for step in range(1, 4):
            browser.submit(code=wrong(code, step))
        time.sleep(1)
        browser.submit(code=code)
        assert "isn't right" in said(browser), "a locked account signed in"
        ask(email)
        time.sleep(2)
        assert len(mails_to(email)) == 1
    finally:
        realm(failureFactor=30)


def nobody_learns_who_has_an_account():
    """an unknown address gets the same pages and no mail"""
    email, _, _ = person("known")
    unknown = f"unknown-{secrets.token_hex(3)}@example.test"
    known_page, unknown_page = ask(email)[0], ask(unknown)[0]
    code = code_for(email)
    for step in (0, 1, 2):
        if step:
            known_page.submit(code=wrong(code, step))
            unknown_page.submit(code=wrong(code, step))
        assert known_page.page.outline() == unknown_page.page.outline(), "the pages differ"
    require_no_mail(unknown)


def the_password_still_works():
    """a person can choose their password instead"""
    email, password, _ = person("password")
    browser, attempt = ask(email)
    browser.submit(usePassword="1")
    assert "password" in browser.page.inputs
    require_signed_in(attempt, browser.submit(username=email, password=password))


def remove_password(user):
    (credential,) = admin(f"/lms/users/{user}/credentials")
    admin(f"/lms/users/{user}/credentials/{credential['id']}", method="DELETE")


def closed_accounts_get_no_code():
    """a disabled account, one that only Google signs in, and one without a password get no code"""
    disabled, _, _ = person("disabled", enabled=False)
    company, _, user = person("google")
    remove_password(user)
    admin(
        f"/lms/users/{user}/federated-identity/google",
        {"identityProvider": "google", "userId": user, "userName": company},
    )
    invited, _, user = person("invited")
    remove_password(user)
    for email in (disabled, company, invited):
        ask(email)
    for email in (disabled, company, invited):
        require_no_mail(email)


def make_admin(user):
    admin(f"/lms/users/{user}/role-mappings/realm", [admin("/lms/roles/lms-admin")])


def an_admin_without_a_second_step_gets_no_code():
    """an admin who has not set up a second step gets no code, also when a group makes them admin"""
    email, _, user = person("new-admin")
    make_admin(user)
    member, _, user = person("group-admin")
    name = f"admins-{secrets.token_hex(3)}"
    admin("/lms/groups", {"name": name})
    (group,) = admin(f"/lms/groups?search={name}")
    admin(f"/lms/groups/{group['id']}/role-mappings/realm", [admin("/lms/roles/lms-admin")])
    admin(f"/lms/users/{user}/groups/{group['id']}", {}, "PUT")
    ask(email)
    ask(member)
    require_no_mail(email)
    require_no_mail(member)


def someone_made_admin_in_the_meantime():
    """a code that was mailed before the person became an admin no longer works"""
    email, _, user = person("promoted")
    browser, _ = ask(email)
    code = code_for(email)
    make_admin(user)
    browser.submit(code=code)
    assert "isn't right" in said(browser), "the code let a new admin in"


def an_admin_needs_the_second_step():
    """an admin with a second step gets a code, and still has to enter the one from their app"""
    email, password, user = person("admin")
    make_admin(user)
    browser, attempt = ask()
    browser.submit(usePassword="1")
    page = browser.submit(username=email, password=password)
    assert "totp" in page.inputs, "expected the page that sets up a second step"
    secret, at = page.fields["totpSecret"], time.time()
    used = totp(secret, at)
    require_signed_in(attempt, attempt.session.submit(totp=used, userLabel="CI"))
    browser, attempt = ask(email)
    browser.submit(code=code_for(email))
    assert "otp" in browser.page.inputs, "the second step was not asked"
    assert "totp" not in browser.page.inputs, "a second step could be set up"
    require_signed_in(attempt, browser.submit(otp=fresh_code(secret, at, used)))


def keycloaks_own_administrators_use_their_password():
    """the realm of Keycloak's own administrators has no second step, so it mails no code"""
    admin("/master", {"smtpServer": MAIL}, "PUT")
    query = urlencode(
        {
            "client_id": "account-console",
            "redirect_uri": KC + "/realms/master/account/",
            "response_type": "code",
            "scope": "openid",
            "code_challenge_method": "S256",
            "code_challenge": "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
        }
    )
    with urlopen(f"{KC}/realms/master/protocol/openid-connect/auth?{query}") as response:
        page = response.read().decode()
    assert 'name="password"' in page and "lms-email-code" not in page


def no_mail_server_no_code():
    """without a mail server people get the password page"""
    email, password, _ = person("no-mail")
    realm(smtpServer={})
    try:
        attempt, page = enter_password(email, password)
        require_signed_in(attempt, page)
    finally:
        realm(smtpServer=MAIL)


MAIL = {
    "host": os.environ.get("TEST_SMTP_HOST", "mail"),
    "port": os.environ.get("TEST_SMTP_PORT", "1025"),
    "from": "no-reply@example.test",
}
# These checks are quicker than a person, which Keycloak would take for guessing.
realm(smtpServer=MAIL, emailTheme="open-lms", quickLoginCheckMilliSeconds=0)
admin("/lms/identity-provider/instances", GOOGLE)
run(
    "email code",
    [
        the_code_signs_in,
        a_new_code_ends_the_old_one,
        guessing_is_limited,
        wrong_codes_lock_the_account,
        nobody_learns_who_has_an_account,
        the_password_still_works,
        closed_accounts_get_no_code,
        an_admin_without_a_second_step_gets_no_code,
        someone_made_admin_in_the_meantime,
        an_admin_needs_the_second_step,
        keycloaks_own_administrators_use_their_password,
        no_mail_server_no_code,
    ],
)
