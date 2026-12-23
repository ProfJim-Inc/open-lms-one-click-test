"""Walks Keycloak's pages as a person would, and says where a check stopped without secrets."""

import re
import sys
import traceback
from http.cookiejar import CookieJar
from io import BytesIO
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, build_opener

from keycloak_sign_in import CLIENT, Form, LocalhostPolicy, SignIn, form_data, require_login

# Where Keycloak's templates put a page's title, its message and what is wrong with a field.
SPOKEN = re.compile(r"kc-page-title|kc-error-message|kc-info-message|input-error-(?!container).+")
VOID = {"br", "hr", "img", "input", "link", "meta"}
SECRETS = [
    (re.compile(r"https?://\S+"), "[link]"),
    (re.compile(r"\S+@\S+"), "[address]"),
    (re.compile(r"[\w-]{32,}"), "[removed]"),
    (re.compile(r"\d{6,}"), "[digits]"),
]


def redacted(text):
    for pattern, instead in SECRETS:
        text = pattern.sub(instead, text)
    return text


class Page(Form):
    """One page: its first form, its links, and what it says by the place it says it."""

    def __init__(self, response, status=200):
        self.status = status
        self.links = []
        self.says = {}
        self._place = None
        self._depth = 0
        self._forms = 0
        super().__init__(response)

    def handle_starttag(self, tag, attrs):
        found = dict(attrs)
        self._forms += tag == "form"
        if self._forms <= 1:
            # A second form is "Try another way", which is not what the page asks for.
            super().handle_starttag(tag, attrs)
        if tag == "a" and found.get("href"):
            self.links.append(found["href"])
        if self._place is None:
            self._place = self._place_of(found)
        if self._place and tag not in VOID:
            self._depth += 1

    @staticmethod
    def _place_of(attrs):
        name = attrs.get("id") or ""
        if SPOKEN.fullmatch(name):
            return name
        return "alert" if "kc-feedback-text" in (attrs.get("class") or "") else None

    def handle_endtag(self, tag):
        if self._place and tag not in VOID:
            self._depth -= 1
            if self._depth == 0:
                self._place = None

    def handle_data(self, data):
        if self._place and data.strip():
            said = self.says.get(self._place, "")
            self.says[self._place] = " ".join(f"{said} {data}".split())

    def outline(self):
        """Enough to tell which page this is: never a value, an address or a link."""
        return redacted(f"HTTP {self.status}, says {self.says}, fields {sorted(self.inputs)}")


class Browser:
    """One person's browser. An error page is a page too, so it is kept and not raised."""

    latest = None

    def __init__(self):
        self._opener = build_opener(HTTPCookieProcessor(CookieJar(LocalhostPolicy())))
        self.page = None
        Browser.latest = self

    def open(self, address, data=None):
        try:
            response = self._opener.open(address, data, timeout=30)
        except HTTPError as error:
            response = error
        with response:
            body = response.read()
            self.page = Page(BytesIO(body), response.status)
        return BytesIO(body)

    def submit(self, **fields):
        assert self.page.action, "this page has no form to send"
        self.open(self.page.action, form_data(**(self.page.fields | fields)))
        return self.page


def enter_password(email, password, browser=None):
    """The sign-in page, filled in. Returns the sign-in and the page that came after."""
    browser = browser or Browser()
    attempt = SignIn(browser)
    require_login(attempt.start())
    return attempt, browser.submit(username=email, password=password)


def require_signed_in(attempt, page):
    assert page.action == CLIENT["redirect_uri"], "the sign-in did not finish"
    return attempt.exchange(page)


def _where(error):
    ours = [step for step in traceback.extract_tb(error.__traceback__) if "__tests__" in step.filename]
    return " > ".join(f"{step.name}:{step.lineno}" for step in ours)


def _report(flow, name, error):
    print(f"FAIL {flow}: {name}")
    print(f"     {type(error).__name__}: {redacted(str(error))}")
    print(f"     at {_where(error)}")
    page = Browser.latest and Browser.latest.page
    print(f"     last page: {page.outline() if page else 'none'}", flush=True)


def run(flow, checks):
    """Runs every check, also after one failed, so that one run shows all there is to fix."""
    failed = 0
    for check in checks:
        name = " ".join(check.__doc__.split())
        Browser.latest = None
        try:
            check()
            print(f"ok   {flow}: {name}", flush=True)
        except Exception as error:  # A refused connection is reported like a failed assertion.
            failed += 1
            _report(flow, name, error)
    sys.exit(1 if failed else 0)
