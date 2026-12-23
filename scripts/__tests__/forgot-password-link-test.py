"""The reset link: who gets one, how long and how often it works, and what it changes."""

import time

from forgot_password import (
    ask_for_link,
    choose,
    new_password,
    new_person,
    open_mailed_link,
    realm_with,
    require_done,
    require_new_password_page,
    require_no_way_on,
)
from keycloak_pages import Browser, enter_password, require_signed_in, run
from mail_catcher import mails_to, only_mail, reset_link, seconds_left

LIFETIME = 30 * 60
LIFESPAN = "actionTokenGeneratedByUserLifespan.reset-credentials"


def require_password(email, password, refused):
    attempt, page = enter_password(email, refused)
    assert "password" in page.inputs, "the refused password was accepted"
    # Two sign-ins within a second look like guessing to Keycloak.
    time.sleep(2)
    attempt, page = enter_password(email, password)
    require_signed_in(attempt, page)


def someone_chooses_a_new_password():
    """a person asks, opens the mail, chooses a password and signs in with it, not with the old one"""
    old, new = new_password(), new_password()
    email, _ = new_person("link-learner", old)
    browser = ask_for_link(email)
    link = reset_link(email)
    assert LIFETIME - 60 < seconds_left(link) <= LIFETIME, "the link does not work for 30 minutes"
    browser.open(link)
    require_new_password_page(browser.page)
    require_done(choose(browser, new))
    require_password(email, new, refused=old)


def nobody_learns_who_has_an_account():
    """an unknown address gets the same page, and no mail is sent to it"""
    email, _ = new_person("link-known", new_password())
    unknown = "link-unknown@example.test"
    known_page, unknown_page = ask_for_link(email).page, ask_for_link(unknown).page
    assert known_page.outline() == unknown_page.outline(), "the two pages differ"
    assert known_page.says == unknown_page.says, "the two pages say something else"
    reset_link(email)
    time.sleep(3)
    assert not mails_to(unknown), "a mail went to an address without an account"


def a_link_works_once():
    """a link that was used does nothing more, in the same browser or in another one"""
    old, new = new_password(), new_password()
    email, _ = new_person("link-twice", old)
    browser = open_mailed_link(email)
    require_done(choose(browser, new))
    for again in (browser, Browser()):
        again.open(reset_link(email))
        require_no_way_on(again.page)
    require_password(email, new, refused=old)


def a_link_runs_out():
    """a link that ran out does nothing"""
    email, _ = new_person("link-late", new_password())
    with realm_with(attributes={LIFESPAN: "1"}):
        browser = ask_for_link(email)
    time.sleep(3)
    browser.open(reset_link(email))
    require_no_way_on(browser.page)


def another_browser_works_too():
    """a link opened in another browser than the one that asked works as well"""
    old, new = new_password(), new_password()
    email, _ = new_person("link-phone", old)
    ask_for_link(email)
    phone = Browser()
    phone.open(reset_link(email))
    require_new_password_page(phone.page)
    require_done(choose(phone, new))
    require_password(email, new, refused=old)


def two_passwords_that_differ():
    """two passwords that don't match are refused on the page, and the next try works"""
    new = new_password()
    email, _ = new_person("link-typo", new_password())
    browser = open_mailed_link(email)
    require_new_password_page(choose(browser, new, again=new_password()))
    assert "input-error-password-confirm" in browser.page.says, "the page does not say why"
    require_done(choose(browser, new))


def a_password_that_breaks_the_rules():
    """seven characters are refused on the page, and eight are taken, as with an invite"""
    email, _ = new_person("link-short", new_password())
    browser = open_mailed_link(email)
    require_new_password_page(choose(browser, new_password()[:7]))
    assert "alert" in browser.page.says, "the page does not say why"
    require_done(choose(browser, new_password()[:8]))


def the_mail_is_ours():
    """the mail has an HTML part and a plain one, and both say what the link does and for how long"""
    email, _ = new_person("link-reader", new_password())
    ask_for_link(email)
    mail = only_mail(email)
    for part in ("HTML", "Text"):
        said = " ".join(mail[part].split()).lower()
        for words in ("create a new password", "30 minutes"):
            assert words in said, f"the {part} part does not say {words!r}"


if __name__ == "__main__":
    run(
        "reset link",
        [
            someone_chooses_a_new_password,
            nobody_learns_who_has_an_account,
            a_link_works_once,
            a_link_runs_out,
            another_browser_works_too,
            two_passwords_that_differ,
            a_password_that_breaks_the_rules,
            the_mail_is_ours,
        ],
    )
