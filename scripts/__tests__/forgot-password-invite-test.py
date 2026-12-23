"""An invited person's first password still comes from the invite's own link, on the real API."""

import os
from importlib import import_module

from forgot_password import (
    OTHER_SIGN_IN,
    admin,
    choose,
    credentials,
    new_password,
    new_person,
    open_mailed_link,
    require_done,
    require_new_password_page,
    require_refusal,
    user_by,
)
from keycloak_pages import Browser, enter_password, require_signed_in, run
from mail_catcher import reset_link

lms = import_module("admin-otp-test")
INVITED = "invited@example.test"


def admin_token():
    password = new_password()
    name = os.environ["BOOTSTRAP_ADMIN_EMAIL"].removesuffix("@example.test")
    email, user = new_person(name, password)
    admin(f"/lms/users/{user}/role-mappings/realm", [admin("/lms/roles/lms-admin")])
    return lms.password_token(admin, email, password)


def invite(token):
    """Invites one person and returns the secret end of the link, which the API gives without mail."""
    (result,) = lms.api(token, "/invites", 200, {"emails": [INVITED]})["results"]
    assert result["outcome"] == "invited", "the person was not invited"
    return result["link"].rsplit("/", 1)[1]


def an_invited_person():
    """an invited person without a password is refused, and the invite's own link still works"""
    opened = f"/invites/open/{invite(admin_token())}"
    assert lms.api("", opened, 200)["account"] == "needs_password", "the invite made no account"
    user = user_by(INVITED)
    require_refusal(open_mailed_link(INVITED).page, OTHER_SIGN_IN)
    assert not credentials(user, "password"), "the reset made a password"

    first = new_password()
    chosen = lms.api("", opened + "/password", 200, {"password": first})
    assert chosen["account"] == "ready", "the invite's link did not set the password"
    attempt, page = enter_password(INVITED, first)
    if {"firstName", "lastName"} & page.inputs:
        # An invite knows no name, so the first sign-in asks for it, as it always did.
        page = attempt.session.submit(email=INVITED, firstName="Test", lastName="Invited")
    require_signed_in(attempt, page)


def an_old_link_after_the_invite():
    """once they have a password, the reset link they asked for earlier works like anyone's"""
    browser = Browser()
    browser.open(reset_link(INVITED))
    require_new_password_page(browser.page)
    new = new_password()
    require_done(choose(browser, new))
    attempt, page = enter_password(INVITED, new)
    require_signed_in(attempt, page)


if __name__ == "__main__":
    run("invited person", [an_invited_person, an_old_link_after_the_invite])
