"""Offline checks for the forgotten-password helpers."""

import base64
import contextlib
import io
import json
import time
import unittest
from io import BytesIO
from unittest.mock import patch

import forgot_password as reset
import keycloak_pages as pages
import mail_catcher as mail
from keycloak_sign_in import SP

LINK = f"{SP}/login-actions/action-token?key=a.b.c&client_id=lms-web&tab_id=x"
SIGN_IN = f"""
<h1 id="kc-page-title">Sign in to <b>Open LMS</b></h1>
<span class="title kc-feedback-text">A link is on its way</span>
<form action="{SP}/login-actions/authenticate"><input name="username" value="a@example.test">
<div id="input-error-container-username"><div id="input-error-username"><img src="x">Wrong</div></div>
<input type="hidden" name="credentialId" value=""></form>
<a href="/realms/lms/login-actions/reset-credentials?tab_id=x">Forgot password?</a>
<form action="{SP}/another-way"><input type="hidden" name="tryAnotherWay" value="on"></form>
"""


def page(html, status=200):
    return pages.Page(BytesIO(html.encode()), status)


class PageTest(unittest.TestCase):
    def test_reads_what_each_place_says(self):
        says = page(SIGN_IN).says
        self.assertEqual(
            says,
            {
                "kc-page-title": "Sign in to Open LMS",
                "alert": "A link is on its way",
                "input-error-username": "Wrong",
            },
        )

    def test_keeps_the_first_form_and_not_the_other_way_in(self):
        found = page(SIGN_IN)
        self.assertEqual(found.action, f"{SP}/login-actions/authenticate")
        self.assertNotIn("tryAnotherWay", found.fields)

    def test_finds_the_link_for_a_forgotten_password(self):
        self.assertTrue(reset.reset_page_link(page(SIGN_IN)).startswith(reset.RESET))
        self.assertIsNone(reset.reset_page_link(page("<a href='/elsewhere'>x</a>")))

    def test_an_outline_holds_no_value_address_or_link(self):
        text = f"<p id='kc-error-message'>{LINK} a@example.test 123456 {'k' * 40}</p>"
        outline = page(SIGN_IN.replace("Wrong", "") + text, 401).outline()
        self.assertIn("HTTP 401", outline)
        self.assertIn("'username'", outline)
        for secret in ("action-token", "@", "123456", "kkk"):
            self.assertNotIn(secret, outline)


class RefusalTest(unittest.TestCase):
    def test_wants_the_right_message_and_no_way_on(self):
        key = reset.OTHER_SIGN_IN
        said = page(f"<p id='kc-error-message'>{reset.message(key)}</p>", 401)
        reset.require_refusal(said, key)
        with self.assertRaises(AssertionError):
            reset.require_refusal(said, reset.ADMIN_WITHOUT_CODE)
        with self.assertRaises(AssertionError):
            reset.require_refusal(page("<input name='password-new'>"), key)


class MailTest(unittest.TestCase):
    def test_takes_the_one_link_out_of_a_mail(self):
        self.assertEqual(mail.link_in(f"Choose:\r\n{LINK}\r\nThanks"), LINK)
        self.assertEqual(mail.link_in(f"<{LINK}> or <{LINK}>"), LINK)
        for text in ("nothing", f"{LINK} {LINK}2"):
            with self.assertRaises(AssertionError):
                mail.link_in(text)

    def test_finds_only_this_persons_mails(self):
        caught = {
            "messages": [
                {"ID": "2", "To": [{"Address": "b@example.test"}]},
                {"ID": "1", "To": [{"Address": "a@example.test"}]},
            ]
        }
        with patch.object(mail, "_get", return_value=caught):
            self.assertEqual(mail.mails_to("a@example.test"), ["1"])

    def test_reads_how_long_a_link_works(self):
        claims = json.dumps({"exp": time.time() + 1800}).encode()
        key = "h." + base64.urlsafe_b64encode(claims).decode().rstrip("=") + ".s"
        self.assertAlmostEqual(mail.seconds_left(f"{SP}?key={key}&x=1"), 1800, delta=5)


class RunTest(unittest.TestCase):
    def test_runs_every_check_and_names_the_page_it_stopped_on(self):
        def breaks():
            """opens the mail"""
            pages.Browser().page = page(SIGN_IN)
            raise AssertionError(f"stopped at {LINK}")

        def works():
            """chooses a password"""

        printed = io.StringIO()
        with contextlib.redirect_stdout(printed), self.assertRaises(SystemExit) as ended:
            pages.run("reset link", [breaks, works])
        self.assertEqual(ended.exception.code, 1)
        text = printed.getvalue()
        self.assertIn("FAIL reset link: opens the mail", text)
        self.assertIn("breaks:", text)
        self.assertIn("Sign in to Open LMS", text)
        self.assertIn("ok   reset link: chooses a password", text)
        self.assertNotIn("action-token", text)


if __name__ == "__main__":
    unittest.main()
