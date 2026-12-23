"""Whether the reset is there at all: `off` without a mail server, `on` with one, and off for good
once an administrator says so."""

import os
import subprocess
import sys
import time

from forgot_password import (
    RESET,
    admin,
    ask_for_link,
    new_password,
    new_person,
    require_no_way_on,
    reset_page_link,
)
from keycloak_pages import Browser, run
from keycloak_sign_in import SignIn
from mail_catcher import mails_to, reset_link

UNOPENED = "switch-unopened"
LEFT_OFF = "LMS password reset left alone: an administrator turned it off."


def wait_until(allowed, seconds):
    # The start script changes the realm in the background, after Keycloak says it is ready.
    until = time.time() + seconds
    while admin("/lms")["resetPasswordAllowed"] != allowed:
        assert time.time() < until, f"the realm's reset setting did not become {allowed}"
        time.sleep(3)


def switch(allowed):
    """What the console does when an administrator uses its Forgot password switch."""
    admin("/lms", {**admin("/lms"), "resetPasswordAllowed": allowed}, "PUT")


def wait_for_log(line, seconds):
    command = [*os.environ["TEST_COMPOSE"].split(), "logs", "--no-log-prefix", "keycloak"]
    until = time.time() + seconds
    while line not in subprocess.run(command, capture_output=True, text=True, check=True).stdout:
        assert time.time() < until, f"the start did not say: {line}"
        time.sleep(3)


def open_address_directly():
    browser = Browser()
    browser.open(f"{RESET}?client_id=lms-web")
    return browser.page


def turned_off():
    """no link on the sign-in page, and its address answers with an error and no form"""
    wait_until(False, 120)
    browser = Browser()
    SignIn(browser).start()
    assert not reset_page_link(browser.page), "the sign-in page still has the link"
    page = open_address_directly()
    assert page.status == 400 and "username" not in page.inputs, "the address still works"


def unopened_link_is_dead():
    """a link that was mailed before the mail server was taken away does nothing"""
    browser = Browser()
    browser.open(reset_link(f"{UNOPENED}@example.test"))
    require_no_way_on(browser.page)
    assert not admin("/lms").get("smtpServer"), "the realm still has the mail server"


def turned_on():
    """the sign-in page has the link, and asking through it sends a mail"""
    wait_until(True, 200)
    email, _ = new_person(UNOPENED, new_password())
    ask_for_link(email)
    reset_link(email)
    assert len(mails_to(email)) == 1, "expected one mail"


def administrator_turns_off():
    """an administrator switches it off in Keycloak, and it is off at once"""
    switch(False)
    turned_off()


def stays_off():
    """the next start with the same mail server leaves it off"""
    wait_for_log(LEFT_OFF, 200)
    turned_off()
    assert admin("/lms")["smtpServer"]["host"] == "mail", "the start changed the mail server"


def administrator_turns_on():
    """switching it on again in Keycloak is enough to send mails"""
    switch(True)
    email, _ = new_person("switch-back-on", new_password())
    ask_for_link(email)
    reset_link(email)


if __name__ == "__main__":
    CHECKS = {
        "off": [turned_off],
        "on": [turned_on],
        "off-by-hand": [administrator_turns_off],
        "off-after-start": [stays_off, administrator_turns_on],
        "off-again": [turned_off, unopened_link_is_dead],
    }
    run(f"reset {sys.argv[1]}", CHECKS[sys.argv[1]])
