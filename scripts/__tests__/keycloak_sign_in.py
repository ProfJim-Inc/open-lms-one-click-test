"""HTTP helpers for sign-in tests against disposable Keycloak realms."""

import base64
import hashlib
import hmac
import json
import os
import secrets
from html.parser import HTMLParser
from http.cookiejar import CookieJar, DefaultCookiePolicy
from io import BytesIO
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPCookieProcessor, Request, build_opener, urlopen

KC = os.environ.get("TEST_AUTH_URL", "http://localhost:8080")
SP = KC + "/realms/lms"
OIDC = SP + "/protocol/openid-connect"
CLIENT = {"client_id": "lms-web", "redirect_uri": "http://localhost:3000/"}

PERIOD = 30


def totp(secret, timestamp, digits=6):
    """RFC 6238 SHA1. The hidden totpSecret is raw text, unlike the Base32 display key."""
    counter = (int(timestamp) // PERIOD).to_bytes(8, "big")
    digest = hmac.digest(secret.encode(), counter, "sha1")
    offset = digest[-1] & 15
    number = int.from_bytes(digest[offset : offset + 4], "big") & 0x7FFFFFFF
    return str(number % (10**digits)).zfill(digits)


def form_data(**fields):
    return urlencode(fields).encode()


def request_tokens(endpoint, **fields):
    try:
        with urlopen(endpoint + "/token", form_data(**fields)) as response:
            return json.load(response)
    except HTTPError as error:
        # Show Keycloak's reason, and leave the body readable for callers that check it.
        body = error.read()
        refused = HTTPError(error.url, error.code, error.msg, error.headers, BytesIO(body))
        refused.add_note(body.decode(errors="replace"))
        raise refused from None


def access_token(endpoint, **fields):
    return request_tokens(endpoint, **fields)["access_token"]


class KeycloakAdmin:
    def __init__(self):
        self.token = access_token(
            KC + "/realms/master/protocol/openid-connect",
            client_id="admin-cli",
            grant_type="password",
            username="admin",
            password=os.environ["KEYCLOAK_ADMIN_PASSWORD"],
        )

    def request(self, path, data=None, method=None):
        request = Request(
            KC + "/admin/realms" + path,
            method=method,
            headers={
                "Authorization": "Bearer " + self.token,
                "Content-Type": "application/json",
            },
            data=json.dumps(data).encode() if data is not None else None,
        )
        with urlopen(request) as response:
            body = response.read()
            return json.loads(body) if body else None


def create_user(admin, email, password):
    admin(
        "/lms/users",
        {
            "username": email,
            "email": email,
            "emailVerified": True,
            "enabled": True,
            "firstName": "Test",
            "lastName": "User",
            "credentials": [{"type": "password", "value": password, "temporary": False}],
        },
    )
    (user,) = admin("/lms/users?" + urlencode({"username": email, "exact": "true"}))
    return user["id"]


class Form(HTMLParser):
    """Read Keycloak's HTML forms without executing JavaScript or needing a browser."""

    def __init__(self, response):
        super().__init__()
        self.action = None
        self.fields = {}
        self.inputs = set()
        self.text = response.read().decode()
        self.feed(self.text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "form":
            self.action = attrs.get("action")
        if tag == "input" and "name" in attrs:
            self.inputs.add(attrs["name"])
            if attrs.get("type", "").lower() == "hidden":
                self.fields[attrs["name"]] = attrs.get("value", "")


class LocalhostPolicy(DefaultCookiePolicy):
    # Browsers treat localhost as a secure context. Keycloak sets Secure even on loopback HTTP.
    def return_ok_secure(self, cookie, request):
        return request.host == "localhost:8080" or super().return_ok_secure(cookie, request)


class SignIn:
    """One lms-web PKCE transaction, optionally reusing browser cookies."""

    def __init__(self, session=None):
        self.session = session or build_opener(HTTPCookieProcessor(CookieJar(LocalhostPolicy())))
        self.verifier = secrets.token_urlsafe(48)
        self.state = secrets.token_urlsafe()

    def start(self, **options):
        digest = hashlib.sha256(self.verifier.encode()).digest()
        query = urlencode(
            dict(
                CLIENT,
                scope="openid profile email",
                response_type="code",
                response_mode="form_post",
                state=self.state,
                code_challenge_method="S256",
                code_challenge=base64.urlsafe_b64encode(digest).decode().rstrip("="),
                **options,
            )
        )
        # form_post lets us collect the authorization code without starting the web app.
        return Form(self.session.open(OIDC + "/auth?" + query))

    def submit(self, form, **fields):
        assert form.action and form.action.startswith(KC + "/realms/")
        return Form(self.session.open(form.action, form_data(**(form.fields | fields))))

    def exchange(self, result):
        return self.exchange_tokens(result)["access_token"]

    def exchange_tokens(self, result):
        assert result.action == CLIENT["redirect_uri"] and result.fields["state"] == self.state
        assert result.fields.get("code") and "error" not in result.fields
        return request_tokens(
            OIDC,
            **CLIENT,
            grant_type="authorization_code",
            code=result.fields["code"],
            code_verifier=self.verifier,
        )


def require_login(login):
    assert login.action and login.action.startswith(SP + "/login-actions/authenticate")
    assert {"username", "password"} <= login.inputs and not {"code", "error"} & login.inputs


def sign_in(email, password):
    session = SignIn()
    login = session.start()
    require_login(login)
    return session, session.submit(login, username=email, password=password)
