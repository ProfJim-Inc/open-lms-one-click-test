"""Offline checks for the disposable Keycloak sign-in test."""

import base64
import json
import unittest
from importlib import import_module
from io import BytesIO
from unittest.mock import patch
from urllib.error import HTTPError

import keycloak_sign_in as kc
from keycloak_sign_in import Form, SP

otp = import_module("admin-otp-test")


class TotpTest(unittest.TestCase):
    def test_rfc_6238_appendix_b_sha1(self):
        for timestamp, expected in [
            (59, "94287082"),
            (1111111109, "07081804"),
            (1111111111, "14050471"),
            (1234567890, "89005924"),
            (2000000000, "69279037"),
            (20000000000, "65353130"),
        ]:
            with self.subTest(timestamp=timestamp):
                secret = "12345678901234567890"
                self.assertTrue(otp.totp(secret, timestamp, digits=8) == expected)
                self.assertTrue(otp.totp(secret, timestamp) == expected[-6:])

    def test_waits_for_a_distinct_code_in_a_new_step(self):
        # Simulate a six-digit collision across consecutive steps.
        with patch.object(otp, "time") as clock, patch.object(otp, "totp") as generate:
            clock.time.side_effect = [49, 61, 91]
            generate.side_effect = ["same", "fresh"]
            self.assertEqual(otp.fresh_code("test", 45, "same"), "fresh")
            self.assertEqual([call.args[0] for call in clock.sleep.call_args_list], [12, 30])

    def test_never_returns_a_code_about_to_change(self):
        with patch.object(otp, "time") as clock, patch.object(otp, "totp") as generate:
            clock.time.side_effect = [87, 89, 91]
            generate.side_effect = ["ending", "fresh"]
            self.assertEqual(otp.fresh_code("test", 45, "used"), "fresh")
            self.assertEqual([call.args[0] for call in clock.sleep.call_args_list], [2, 2])


class TokenErrorTest(unittest.TestCase):
    def test_shows_why_keycloak_refused(self):
        body = BytesIO(b'{"error_description":"Invalid user credentials"}')
        error = HTTPError(SP, 400, "Bad Request", {}, body)
        with patch.object(kc, "urlopen", side_effect=error), self.assertRaises(HTTPError) as caught:
            kc.request_tokens(SP)
        self.assertIn("Invalid user credentials", caught.exception.__notes__[0])
        self.assertIn("Invalid user credentials", json.load(caught.exception)["error_description"])


class PermissionTest(unittest.TestCase):
    def test_refuses_unregistered_and_unauthenticated_responses(self):
        for status, code in [(403, "not_registered"), (401, "unauthenticated")]:
            body = BytesIO(json.dumps({"error": {"code": code}}).encode())
            error = HTTPError(otp.API, status, "", {}, body)
            with patch.object(otp, "urlopen", side_effect=error), self.assertRaises(AssertionError):
                otp.api("test", otp.ADMIN_ROUTE, 403)

    def test_requires_the_same_subject_and_an_otp_array_entry(self):
        for subject, methods in [("other", ["otp"]), ("admin", ["pwd"]), ("admin", "otp")]:
            payload = json.dumps({"sub": subject, "amr": methods}).encode()
            encoded = base64.urlsafe_b64encode(payload).decode().rstrip("=")
            with self.assertRaises(AssertionError):
                otp.check_token(f"header.{encoded}.signature", "admin", otp=True)


class ChallengeTest(unittest.TestCase):
    def test_requires_otp_form_without_authorization_code(self):
        def form(inputs):
            action = SP + "/login-actions/authenticate?a=1&amp;b=2"
            return Form(BytesIO(f'<form action="{action}">{inputs}</form>'.encode()))

        challenge = '<input name="otp"><input type="hidden" name="selectedCredentialId" value="id">'
        page = form(challenge)
        otp.require_challenge(page)
        self.assertTrue(page.action.endswith("?a=1&b=2"))
        self.assertEqual(page.fields, {"selectedCredentialId": "id"})
        for inputs in ['<input name="password">', challenge + '<input type="hidden" name="code">']:
            with self.assertRaises(AssertionError):
                otp.require_challenge(form(inputs))
