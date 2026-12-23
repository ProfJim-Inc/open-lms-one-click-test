"""People with a one-time code must enter it, and an admin without one is refused."""

import time
from importlib import import_module

from forgot_password import (
    ADMIN_WITHOUT_CODE,
    admin,
    choose,
    credentials,
    new_password,
    new_person,
    open_mailed_link,
    require_code_page,
    require_done,
    require_new_password_page,
    require_refusal,
)
from keycloak_pages import enter_password, require_signed_in, run
from keycloak_sign_in import PERIOD, totp

fresh_code = import_module("admin-otp-test").fresh_code


class Codes:
    """An authenticator app: each code once, and never one that is about to change."""

    def __init__(self, secret):
        self.secret = secret
        self.at = time.time()
        self.used = totp(secret, self.at)

    def next(self):
        self.used = fresh_code(self.secret, self.at, self.used)
        self.at = time.time()
        return self.used

    def wrong(self):
        near = {totp(self.secret, time.time() + step * PERIOD) for step in (-2, -1, 0, 1, 2)}
        return next(f"{n:06}" for n in range(9) if f"{n:06}" not in near)


def make_admin(user):
    admin(f"/lms/users/{user}/role-mappings/realm", [admin("/lms/roles/lms-admin")])


def set_up_codes(email, password):
    """The first sign-in of someone who has to set up a code."""
    attempt, page = enter_password(email, password)
    assert "totp" in page.inputs, "expected the page that sets up a one-time code"
    codes = Codes(page.fields["totpSecret"])
    page = attempt.session.submit(totp=codes.used, userLabel="CI")
    require_signed_in(attempt, page)
    return codes


def reset_with_code(email, user, password):
    codes = set_up_codes(email, password)
    before = credentials(user, "otp")
    assert len(before) == 1, "expected one code setup"

    browser = open_mailed_link(email)
    require_code_page(browser.page)
    require_code_page(browser.submit(otp=codes.wrong()))
    require_new_password_page(browser.submit(otp=codes.next()))
    new = new_password()
    require_done(choose(browser, new))
    assert credentials(user, "otp") == before, "the reset changed the code setup"

    attempt, page = enter_password(email, new)
    require_code_page(page)
    require_signed_in(attempt, attempt.session.submit(otp=codes.next()))


def someone_with_a_code():
    """a person with a code gets past a wrong one only with the right one, and keeps the setup"""
    password = new_password()
    email, user = new_person("code-learner", password)
    admin(f"/lms/users/{user}", {"requiredActions": ["CONFIGURE_TOTP"]}, "PUT")
    reset_with_code(email, user, password)


def an_admin_with_a_code():
    """an admin with a code enters it too, and it still works at the next sign-in"""
    password = new_password()
    email, user = new_person("code-admin", password)
    make_admin(user)
    reset_with_code(email, user, password)


def require_admin_refused(email, user, password):
    require_refusal(open_mailed_link(email).page, ADMIN_WITHOUT_CODE)
    assert not credentials(user, "otp"), "the reset set up a code"
    # The old password still leads to the page where an admin sets up a code.
    _, page = enter_password(email, password)
    assert "totp" in page.inputs, "the old password no longer works"


def an_admin_without_a_code():
    """an admin without a code is refused, and the old password still works"""
    password = new_password()
    email, user = new_person("codeless-admin", password)
    make_admin(user)
    require_admin_refused(email, user, password)


def an_admin_through_a_group():
    """someone who is an admin through a group is refused in the same way"""
    password = new_password()
    email, user = new_person("codeless-group-admin", password)
    admin("/lms/groups", {"name": "reset-admins"})
    (group,) = admin("/lms/groups?search=reset-admins&exact=true")
    admin(f"/lms/groups/{group['id']}/role-mappings/realm", [admin("/lms/roles/lms-admin")])
    admin(f"/lms/users/{user}/groups/{group['id']}", None, "PUT")
    require_admin_refused(email, user, password)


if __name__ == "__main__":
    run(
        "one-time code",
        [
            someone_with_a_code,
            an_admin_with_a_code,
            an_admin_without_a_code,
            an_admin_through_a_group,
        ],
    )
