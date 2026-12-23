"""Reads what a disposable Keycloak mailed, from the throwaway catcher in Compose."""

import base64
import json
import os
import re
import time
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

from keycloak_sign_in import SP

CATCHER = os.environ.get("TEST_MAIL_URL", "http://localhost:8025") + "/api/v1"
LINK = re.compile(re.escape(SP) + r"/login-actions/action-token\?[^\s<>\"]+")


def _get(path):
    with urlopen(CATCHER + path, timeout=30) as response:
        return json.load(response)


def mails_to(address):
    """The ids of this person's mails, the newest first."""
    caught = _get("/messages?limit=500")["messages"]
    return [mail["ID"] for mail in caught if any(to["Address"] == address for to in mail["To"])]


def link_in(text):
    links = set(LINK.findall(text))
    assert len(links) == 1, f"expected one reset link in the mail, found {len(links)}"
    return links.pop()


def only_mail(address, seconds=20):
    """The one mail this person was sent, with its two parts. It is sent before the page answers."""
    until = time.time() + seconds
    while not (mails := mails_to(address)):
        assert time.time() < until, "no reset mail arrived"
        time.sleep(0.5)
    assert len(mails) == 1, f"expected one mail, found {len(mails)}"
    return _get("/message/" + mails[0])


def reset_link(address):
    return link_in(only_mail(address)["Text"])


def seconds_left(link):
    """How long the link still works, by the date Keycloak signed into it."""
    payload = parse_qs(urlsplit(link).query)["key"][0].split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    return claims["exp"] - time.time()
