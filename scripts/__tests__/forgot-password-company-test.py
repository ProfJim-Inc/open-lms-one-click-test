"""People who sign in through a company or a directory never get a first password here."""

import secrets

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
from keycloak_pages import Browser, require_signed_in, run
from keycloak_sign_in import KC, SP, SignIn

COMPANY = KC + "/realms/company"
EMPLOYEE = "employee@example.test"
# The person in deploy/compose/ldap-test.ldif.
DIRECTORY_PERSON = "alice@example.test"


def add_company(password):
    """A second realm that plays the company's own sign-in server, over OpenID Connect."""
    secret = secrets.token_hex(24)
    client = {
        "clientId": "lms",
        "secret": secret,
        "protocol": "openid-connect",
        "publicClient": False,
        "standardFlowEnabled": True,
        "redirectUris": [f"{SP}/broker/company/endpoint"],
    }
    person = {
        "username": "employee",
        "email": EMPLOYEE,
        "emailVerified": True,
        "enabled": True,
        "firstName": "Test",
        "lastName": "Employee",
        "credentials": [{"type": "password", "value": password, "temporary": False}],
    }
    admin("", {"realm": "company", "enabled": True, "clients": [client], "users": [person]})
    oidc = COMPANY + "/protocol/openid-connect"
    config = {
        "clientId": "lms",
        "clientSecret": secret,
        "clientAuthMethod": "client_secret_post",
        "defaultScope": "openid profile email",
        "issuer": COMPANY,
        "authorizationUrl": oidc + "/auth",
        "tokenUrl": oidc + "/token",
        "jwksUrl": oidc + "/certs",
        "useJwksUrl": "true",
        "validateSignature": "true",
    }
    admin(
        "/lms/identity-provider/instances",
        {
            "alias": "company",
            "providerId": "oidc",
            "enabled": True,
            "trustEmail": True,
            "config": config,
        },
    )


def sign_in_through_company(password):
    browser = Browser()
    attempt = SignIn(browser)
    attempt.start(kc_idp_hint="company")
    assert (browser.page.action or "").startswith(COMPANY), "expected the company's sign-in page"
    require_signed_in(attempt, browser.submit(username="employee", password=password))


def company_sign_in():
    """someone from a company is refused, has no password after it, and still signs in as before"""
    password = new_password()
    add_company(password)
    sign_in_through_company(password)
    user = user_by(EMPLOYEE)
    assert not credentials(user, "password"), "the first sign-in left a password"
    require_refusal(open_mailed_link(EMPLOYEE).page, OTHER_SIGN_IN)
    assert not credentials(user, "password"), "the reset made a password"
    sign_in_through_company(password)


def linked_with_a_password_here():
    """someone with a password here who is also linked to a company resets it, and stays linked"""
    email, user = new_person("linked", new_password())
    link = {"identityProvider": "company", "userId": secrets.token_hex(8), "userName": "linked"}
    linked = f"/lms/users/{user}/federated-identity"
    admin(f"{linked}/company", link)
    browser = open_mailed_link(email)
    require_new_password_page(browser.page)
    require_done(choose(browser, new_password()))
    assert len(credentials(user, "password")) == 1, "the reset left more than one password"
    assert admin(linked) == [link], "the reset changed the link to the company"


def directory_sign_in():
    """someone from an LDAP directory is refused, and has no password of their own after it"""
    user = user_by(DIRECTORY_PERSON)
    assert not credentials(user, "password"), "the directory sync left a password"
    require_refusal(open_mailed_link(DIRECTORY_PERSON).page, OTHER_SIGN_IN)
    assert not credentials(user, "password"), "the reset made a password"


if __name__ == "__main__":
    run("company sign-in", [company_sign_in, linked_with_a_password_here, directory_sign_in])
