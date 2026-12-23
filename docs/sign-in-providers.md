# Add Google, Microsoft Entra or Okta to the sign-in page

This adds a "Sign in with …" button next to the password. It takes about 15 minutes and
happens in Keycloak, not in the LMS. **Settings → Sign-in** in the LMS then lists the new button.

If you changed Keycloak to ask for the email first and the password on a second page, that list shows
only the buttons and leaves out **Email and password**. Signing in with a password still works.

Does the school or company send **groups** that should give LMS roles, or does it ask for SAML?
Use the [SAML guide](sign-in-saml.md) instead. It covers Entra, Okta, Google Workspace and AD FS.

## Before you start

- **Addresses:** you need the public HTTPS address of Keycloak, here `https://auth.example.org`.
- **Email:** in Keycloak's `lms` realm, set up **Realm settings → Email** and turn on **Verify
  email** under **Realm settings → Login**. The LMS links a person only by a verified email.
- **People:** the button does not create LMS accounts. Add each person in the LMS first, or let
  [account sync](scim.md) do it. The email must match exactly.
- **Older installs:** if **Authentication** has no flow named **LMS after SSO**,
  [add it](sign-in-saml.md#add-the-flow-to-an-existing-realm).

## 1. Choose a short name

Use `google`, `entra` or `okta`. It becomes part of the redirect address, so **do not change it
later**. The redirect address to give the provider is:

```text
https://auth.example.org/realms/lms/broker/<short name>/endpoint
```

## 2. Register the LMS with the provider

Each one gives you a **client ID** and a **client secret**. Treat the secret like a password.

### Google

1. In the [Google Cloud console](https://console.cloud.google.com/auth/clients), set up the
   consent screen. Choose **Internal** if only your own Google Workspace should sign in.
2. Create an OAuth client of type **Web application** and add the redirect address under
   **Authorized redirect URIs**.

### Microsoft Entra

1. In the [Entra admin center](https://entra.microsoft.com), open **App registrations → New
   registration**. Choose accounts in **this organizational directory only**, and add the redirect
   address with the platform **Web**.
2. Under **Certificates & secrets**, create a client secret and copy its **value**. Note the day it
   expires: sign-in stops then until you put a new one in Keycloak.
3. Under **Token configuration**, add the optional ID token claim `email`. Check that people have
   an email address filled in.
4. Copy the **Application (client) ID** and the **Directory (tenant) ID**.

### Okta

1. Open **Applications → Create App Integration**. Choose **OIDC** and **Web Application**.
2. Replace the sample under **Sign-in redirect URIs** with the redirect address. **Sign-out redirect
   URIs** can stay empty.
3. Under **Assignments**, choose who may sign in. If you choose everyone, Okta also switches on
   **Federation Broker Mode**. Switch it off if this app should also sync accounts later.
4. Save, and copy the **client secret** at once. Okta shows it only this one time.

## 3. Add it in Keycloak

In the `lms` realm, open **Identity providers**. For Google choose **Google**. For Entra and Okta
choose **OpenID Connect v1.0**.

| Field                  | Value                                                                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Alias**              | The short name from step 1 (Google sets its own)                                                                                                                                                 |
| **Display name**       | What the button says after "Sign in with", for example `Microsoft`                                                                                                                               |
| **Discovery endpoint** | Entra: `https://login.microsoftonline.com/<tenant ID>/v2.0/.well-known/openid-configuration`<br>Okta: `https://<your org>.okta.com/.well-known/openid-configuration`<br>Google: does not need it |
| **Client ID, secret**  | From step 2                                                                                                                                                                                      |
| **Hosted Domain**      | Google only: your Workspace domain, so other Google accounts are refused                                                                                                                         |

Save, then set these under the provider's **Advanced settings**:

- **Scopes:** `openid profile email`.
- **Post login flow:** **LMS after SSO**. It asks admins for their second code.
- **Trust email:** leave it **off**. Keycloak then checks the address itself, once.
- **First login flow override:** leave it as it is.

If Keycloak cannot reach the discovery endpoint, its server has no way out to the internet. Signing
in needs that too, so open it in your firewall first.

## 4. Try it

1. Open the LMS in a private window. The button is on the sign-in page.
2. Sign in as **one person who is not an admin** and whose email is already in the LMS.
3. In the LMS, open **Settings → Sign-in**. The button is in the list.

Someone who already has a password for the LMS sees **Account already exists** the first time. They
choose **Add to existing account** and confirm it by email. If the realm has no mail server,
Keycloak asks for their LMS password instead. After that the button signs them in directly.

**Signing out of the LMS does not sign anyone out of the provider.** On a shared computer, the next
person could press the button and get in as them, so they should sign out there too.

For someone who runs the LMS, follow
[two-step sign-in for school accounts](sign-in-saml.md#two-step-sign-in-after-saml) before you give
them the `lms-admin` role. Keep one admin account with a password, in case the provider is down.

## When it does not work

| What you see                                         | What to check                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| The provider says the redirect address is wrong      | It must match step 1 exactly, with `https` and the short name      |
| Sign-in works, then the LMS says there is no account | The email in the LMS is different, or not verified yet             |
| It worked for months and then stopped for everyone   | The client secret expired. Create a new one and put it in Keycloak |
| The button is missing                                | The provider is off, or **Hide on login page** is on               |

To take a button away, switch the provider off in Keycloak. Its accounts and links stay.
