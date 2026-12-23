"""A realm from before this feature ends up with the same reset as a new one, and stays so."""

import json
import os
import re
import subprocess
from pathlib import Path
from urllib.parse import quote

from forgot_password import admin, realm_with
from keycloak_pages import run

FLOW = "LMS reset password"
SCRIPT = "/opt/keycloak/bin/apply-password-reset.sh"
# The same way in as at start-up, without a password on a command line.
AGAIN = f'KC_CLI_PASSWORD="$KC_BOOTSTRAP_ADMIN_PASSWORD" bash {SCRIPT}'


def steps(realm):
    """Every step of the reset with its settings, without the ids that differ between realms."""
    found = []
    for step in admin(f"/{realm}/authentication/flows/{quote(FLOW)}/executions"):
        settings = step.get("authenticationConfig")
        config = settings and admin(f"/{realm}/authentication/config/{settings}")["config"]
        names = ("level", "index", "requirement", "displayName", "providerId", "alias")
        found.append({name: step.get(name) for name in names} | {"config": config})
    return found


def whole_realm():
    return admin("/lms"), admin(f"/lms/authentication/flows/{quote(FLOW)}/executions")


def run_again():
    """Runs the script as a start does."""
    command = [*os.environ["TEST_COMPOSE"].split(), "exec", "-T", "keycloak", "bash", "-c", AGAIN]
    return subprocess.run(command, capture_output=True, text=True, timeout=400)


def apply_again():
    """What a start that went well says it did."""
    done = run_again()
    assert done.returncode == 0, "the script failed"
    return done.stdout.strip().splitlines()[-1]


def add_new_realm():
    text = Path("deploy/keycloak/lms-realm.json").read_text(encoding="utf-8")
    # Keycloak fills these in only when it imports a file at its start.
    realm = json.loads(re.sub(r"\$\{\w+:([^}]+)\}", r"\1", text))
    admin("", {**realm, "realm": "fresh"})


def same_as_a_new_realm():
    """the start added the same steps and settings that a new install is made with"""
    add_new_realm()
    old, new = admin("/lms"), admin("/fresh")
    for setting in ("resetCredentialsFlow", "emailTheme"):
        assert old[setting] == new[setting], f"{setting} differs from a new realm"
    assert old["resetCredentialsFlow"] == FLOW, "the reset uses another flow"
    assert steps("lms") == steps("fresh"), "the steps differ from a new realm"
    assert not new["resetPasswordAllowed"], "a new realm has the reset on before mail is set"


def nothing_changes_the_second_time():
    """a second start leaves the realm as it is"""
    before = whole_realm()
    assert before[0]["passwordPolicy"] == "length(8)", "a realm without a rule did not get ours"
    assert apply_again() == "turned on"
    assert whole_realm() == before, "the second time changed the realm"


def a_changed_setting_is_an_error():
    """a step's setting that someone changed by hand is an error, and nothing is applied"""
    found = admin(f"/lms/authentication/flows/{quote(FLOW)}/executions")
    (step,) = (s for s in found if s.get("alias") == "LMS reset code not entered")
    address = f"/lms/authentication/config/{step['authenticationConfig']}"
    ours = admin(address)
    admin(address, {**ours, "config": {**ours["config"], "check_result": "executed"}}, "PUT")
    try:
        before = whole_realm()
        done = run_again()
        assert done.returncode == 1, "the start accepted the changed setting"
        assert "was changed by hand" in done.stderr, "the start failed for another reason"
        assert whole_realm() == before, "the start changed the realm"
    finally:
        admin(address, ours, "PUT")
    assert apply_again() == "turned on", "the start still fails with our own setting back"


def their_password_rules_stay():
    """an administrator's own password rules survive a start with the reset on"""
    with realm_with(passwordPolicy="length(12) and digits(1)"):
        rules = admin("/lms")["passwordPolicy"]
        assert apply_again() == "turned on"
        assert admin("/lms")["passwordPolicy"] == rules, "the start changed the password rules"


def a_reset_made_by_hand_stays():
    """a reset that an administrator set up by hand is left exactly as it is"""
    by_hand = {"emailTheme": "keycloak", "smtpServer": {"host": "theirs", "from": "a@example.test"}}
    try:
        with realm_with(attributes={"lms.password-reset": "off"}, **by_hand):
            before = whole_realm()
            assert apply_again().startswith("left alone"), "the start took the reset over"
            assert whole_realm() == before, "the start changed the realm"
    finally:
        # Keycloak hands out no mail password to put back, so the start gives it again.
        apply_again()
    assert admin("/lms")["smtpServer"]["host"] == "mail", "the realm did not get its mail back"


if __name__ == "__main__":
    run(
        "existing install",
        [
            same_as_a_new_realm,
            nothing_changes_the_second_time,
            a_changed_setting_is_an_error,
            their_password_rules_stay,
            a_reset_made_by_hand_stays,
        ],
    )
