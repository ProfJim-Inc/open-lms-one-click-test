"""Offline checks for the session-end probes."""

import base64
import json
import unittest
from importlib import import_module
from io import BytesIO
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs

import keycloak_sign_in as kc

end = import_module("session-end-test")


def response(data):
    body = BytesIO(json.dumps(data).encode())
    body.status = 200
    return body


class SessionTest(unittest.TestCase):
    def test_code_exchange_keeps_refresh_token_and_checks_state(self):
        browser = kc.SignIn()
        again = kc.SignIn(browser.session)
        self.assertIs(again.session, browser.session)
        self.assertNotEqual(again.state, browser.state)
        html = (
            b'<form action="http://localhost:3000/">'
            b'<input type="hidden" name="code" value="test"></form>'
        )
        form = kc.Form(BytesIO(html))
        form.fields["state"] = browser.state
        tokens = {"access_token": "access", "refresh_token": "first"}
        with patch.object(kc, "urlopen", return_value=response(tokens)) as send:
            with self.assertRaises(AssertionError):
                again.exchange_tokens(form)
            self.assertEqual(browser.exchange_tokens(form), tokens)
            fields = parse_qs(send.call_args.args[1])
            self.assertEqual(fields[b"code_verifier"], [browser.verifier.encode()])

    def test_refresh_uses_latest_grant_and_requires_invalid_grant_at_end(self):
        tokens = {"access_token": "access", "refresh_token": "next"}
        with patch.object(kc, "urlopen", return_value=response(tokens)) as send:
            self.assertEqual(end.refresh("first"), "next")
            fields = parse_qs(send.call_args.args[1])
            self.assertEqual(fields[b"grant_type"], [b"refresh_token"])
            self.assertEqual(fields[b"refresh_token"], [b"first"])
            self.assertEqual(fields[b"client_id"], [b"lms-web"])
        for status, error in [(400, "invalid_grant"), (400, "invalid_client"), (500, "invalid_grant")]:
            failure = HTTPError(kc.OIDC, status, "", {}, response({"error": error}))
            with patch.object(kc, "urlopen", side_effect=failure):
                if (status, error) == (400, "invalid_grant"):
                    end.require_refused("next")
                else:
                    with self.assertRaises(AssertionError):
                        end.require_refused("next")
        with patch.object(kc, "urlopen", return_value=response(tokens)):
            with self.assertRaises(AssertionError):
                end.require_refused("next")

    def test_requires_password_form_without_callback_or_error(self):
        def page(inputs):
            action = kc.SP + "/login-actions/authenticate"
            return kc.Form(BytesIO(f'<form action="{action}">{inputs}</form>'.encode()))

        login = '<input name="username"><input name="password">'
        kc.require_login(page(login))
        for inputs in [
            '<input name="otp">',
            login + '<input name="code">',
            login + '<input name="error">',
        ]:
            with self.assertRaises(AssertionError):
                kc.require_login(page(inputs))

    def test_checks_issued_lifetime_in_both_directions(self):
        def token(exp):
            claims = json.dumps({"iat": 1000, "exp": exp}).encode()
            return "header." + base64.urlsafe_b64encode(claims).decode().rstrip("=") + ".signature"

        self.assertEqual(end.access_expiry(token(1060), 60), 1060)
        for expiry in [1059, 1061, 1300]:
            with self.assertRaises(AssertionError):
                end.access_expiry(token(expiry), 60)

    def test_api_requires_the_registered_person_then_unauthenticated(self):
        email = "session@example.test"
        with patch.object(end, "urlopen", return_value=response({"email": email})):
            end.check_api("access", email)
        with patch.object(end, "urlopen", return_value=response({"email": "other@example.test"})):
            with self.assertRaises(AssertionError):
                end.check_api("access", email)
        with patch.object(end, "urlopen", return_value=response({"email": email})):
            with self.assertRaises(AssertionError):
                end.check_api("access", None)
        for status, code in [
            (401, "unauthenticated"),
            (401, "wrong_error"),
            (403, "not_registered"),
            (503, "auth_unavailable"),
        ]:
            error = HTTPError("", status, "", {}, response({"error": {"code": code}}))
            with patch.object(end, "urlopen", side_effect=error):
                if code == "unauthenticated":
                    end.check_api("access", None)
                else:
                    with self.assertRaises(AssertionError):
                        end.check_api("access", None)

    def test_wait_uses_remaining_time_and_rejects_a_missed_probe(self):
        with patch.object(end, "time") as clock:
            clock.monotonic.side_effect = [30, 150, 312, 312]
            end.wait_until(150)
            clock.sleep.assert_called_once_with(120)
            with self.assertRaises(AssertionError):
                end.wait_until(305)
