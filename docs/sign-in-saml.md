# Sign in to the LMS with SAML 2.0

Keycloak acts as the SAML service provider (SP) for your school's identity provider (IdP).
The school appears on the Keycloak sign-in page. The LMS continues to use OpenID Connect
(OIDC) with the `lms-web` client. Keep the API issuer and audience unchanged. Start with one
assigned pilot user whose work email matches an enabled LMS account and who is not an LMS admin.

## Two-step sign-in after SAML

For school accounts, **enrol before assigning `lms-admin`**. Anyone controlling the school
sign-in could enrol a device or use an old session to replace one. Never map school claims
or groups to this role. The LMS grants admin permissions separately, and never assigns this role
to an account that a school's sign-in is linked to: its page says to check the device first.

1. Have the person sign in through the school at `<Keycloak URL>/realms/lms/account/`.
2. Under **Account security → Signing in → Set up Authenticator application**, have them
   scan the QR code and enter a code to save the device.
3. In **Users → select the user → Credentials**, verify with them that only their device is listed.
4. Under **Role mapping → Assign role**, assign the `lms-admin` realm role locally.
5. Immediately sign the person out of all sessions under **Sessions**.
6. Check the device list again.
7. Have them sign in to the LMS through the school with a fresh code and check their admin access.

**LMS after SSO** prompts admins for a Keycloak code even if the school checked another
factor. Other users get a code prompt only if they have enrolled a device.

Keycloak 26 treats **Configure OTP** as a required action. The setup code registers the
device. Only a successful **OTP Form** execution records the `otp` reference in the session.
The [`oidc-amr-mapper`](https://www.keycloak.org/admin-api/protocol-mappers) on `lms-web`
includes that reference in the access token's `amr` array. With
[two-step sign-in enforced](deploy.md#two-step-sign-in-for-admins), the API returns 403 for
admin requests until that challenge succeeds. If an admin has no other role that opens the
admin area, it asks them to see whoever runs sign-in, who checks the device with them before
assigning `lms-admin`.

**Before you link a school to an account that already holds `lms-admin`,** check that the
person's own device is set up under **Credentials**, and check that list again after the first
sign-in through the school. With no device set up yet, whoever controls the school sign-in
could be the first to set one up.

## Prepare Keycloak

1. Select the `lms` realm in the Keycloak admin console. Render and development Compose
   import it on first start.
   See [the deployment guide](deploy.md#create-the-account-by-hand) for console access.
2. New `lms` realms set `adminEventsEnabled` and `adminEventsDetailsEnabled` to `true`.
   Startup import skips existing realms. For an existing realm, open **Realm settings →
   Events → Admin events settings**, turn on **Save events** and **Include representation**,
   then save. Review IdP setup, mapper changes and certificate rotations under
   **Events → Admin events**.
   See [Keycloak's admin event settings](https://www.keycloak.org/docs/latest/server_admin/index.html#auditing-admin-events).
3. Reserve `samlGroups.<alias>` for each school's importer. The scripts add these
   multivalued fields to **Realm settings → User profile**. Only admins may view or edit
   them. Leave the default value blank. Never set these fields on Keycloak groups or
   through other providers. If users could edit a field before, clear its values and end
   their sessions first.
4. For an existing realm, [apply the flow and token mappers](#add-the-flow-to-an-existing-realm).
   New realms import the flow and session mapper on first start.
5. Choose a permanent, unique alias such as `work-sso`. Use letters, digits, hyphens and
   underscores. Avoid reserved names such as `__proto__` and `constructor`. Give the IdP
   administrator these values using the public Keycloak URL and alias.

| Field                                       | Example                                                        |
| ------------------------------------------- | -------------------------------------------------------------- |
| SP entity ID (audience)                     | `https://auth.example.org/realms/lms`                          |
| Assertion consumer service (ACS), HTTP-POST | `https://auth.example.org/realms/lms/broker/work-sso/endpoint` |

### Add the flow to an existing realm

Startup import skips existing realms. From the repository root, use Node.js 26 and a
short-lived admin token with `manage-realm`, `manage-clients` and `manage-identity-providers`
in `lms`. Check the [admin OTP prerequisites](deploy.md#upgrade-an-existing-realm) first.
The `lms-admin` role and `lms-web` client must exist, **Browser** must use **LMS browser**,
and **Trust email** must be off for each selected provider.

```bash
export KEYCLOAK_URL=https://auth.example.org
read -rs -p 'Keycloak admin access token: ' KEYCLOAK_ADMIN_TOKEN
printf '\n'
export KEYCLOAK_ADMIN_TOKEN
node scripts/apply-saml-flow.mjs --all-saml
```

This previews the changes. Review the OTP policy, **Configure OTP** action, user profile
fields and `lms-web` token mappers. Then apply the same selection.

```bash
node scripts/apply-saml-flow.mjs --apply --all-saml
unset KEYCLOAK_ADMIN_TOKEN
```

With no schools installed, `--all-saml` prepares the realm for the first school. You can
also supply one or more installed aliases separated by spaces. The script checks the flow
before updating providers. A matching run makes no changes. Avoid concurrent edits. If a
mapper or flow conflicts, review it in the console. If cleanup fails, check **Events →
Admin events** before retrying.

Both scripts check provider mappers, `lms-web` and its default and optional client scopes.
If a provider assigns Keycloak groups or a scope puts school names in `groups`, the LMS
treats them as ordinary Keycloak groups. It cannot keep them separate by school.

If the script was stopped halfway, the next run can report that **LMS after SSO** differs.
Under **Authentication**, check that no provider uses that flow, delete it and run the
script again.

To go back, set **Post login flow** to **None** for the school. Its admins then get 403
when they sign in with the school's button.

### Update an installed provider

The command above updates each selected provider in place and keeps account links and
the first-login flow. Keycloak 26.8.4 [masks the broker client secret](https://github.com/keycloak/keycloak/blob/26.8.4/server-spi-private/src/main/java/org/keycloak/models/utils/StripSecretsUtils.java#L188-L191)
and [restores the stored value on update](https://github.com/keycloak/keycloak/blob/26.8.4/services/src/main/java/org/keycloak/services/resources/admin/IdentityProviderResource.java#L229-L241)
when the mask is returned and reuse is allowed. SAML uses the
[default reuse rule](https://github.com/keycloak/keycloak/blob/26.8.4/server-spi/src/main/java/org/keycloak/models/IdentityProviderModel.java#L307-L313).
For each school that imports groups, check its **Groups** mapper. Set **User Attribute**
to `samlGroups.<alias>` and **Sync mode** to **Force**. Keep one named source attribute.
Remove any old hardcoded group source and shared token mappers. Rerun the script to add
the profile field and token mapper for each selected school that imports groups.

Use these **manual steps** only if you cannot run the script.

1. Match the [realm file](../deploy/keycloak/lms-realm.json) under **Authentication**.
   Use SHA1 TOTP with six digits and a 30-second period. Enable **Configure OTP** with
   **Default action** off. Add the **Authentication methods** AMR mapper to the dedicated
   `lms-web` scope with **Add to access token** on.
2. Create the unbound basic flow **LMS after SSO** with **Allow access** required, then
   the two conditional basic sub-flows in file order. Make every inner step required.
   **LMS SSO admin OTP** checks the `lms-admin` role then OTP. **LMS SSO voluntary OTP**
   checks the negated role, **User configured**, then OTP. Copy the configuration aliases
   from the file. Only the admin OTP form gets reference `otp` with maximum age `36000`
   seconds. Giving the voluntary form that reference would count a learner’s code as
   admin proof.
3. Under **Identity providers → alias → Advanced settings**, set **Post login flow** to
   **LMS after SSO**. Leave the first-login flow intact and **Trust email** off.
4. Copy the `saml_idp` mapper from the realm file to the dedicated `lms-web` scope.
   For each school that imports groups, add its admin-only profile field as described
   above. Add a multivalued **User Attribute** mapper from `samlGroups.<alias>` to
   `saml_groups.<alias>`. [Keycloak 26.8.4 splits the claim at the dot](https://github.com/keycloak/keycloak/blob/26.8.4/server-spi-private/src/main/java/org/keycloak/utils/JsonUtils.java#L33-L62).
   Hyphens stay in the alias. Set the type to **String**, turn off aggregation and include
   it only in the access token. Leave the full-path `groups` mapper unchanged.

After either method, **end existing admin sessions** under **Users → Sessions** for each
affected user. The script never ends sessions. Verify a fresh school sign-in with an admin
and an unenrolled learner. Previously issued tokens can remain valid until expiry.

## Set up the identity provider

Configure the IdP to accept HTTP-Redirect sign-in requests and return signed assertions
by HTTP-POST. Always send the work email as a separate `email` attribute. Attribute names
are case-sensitive.

### Choose a permanent identifier

Keycloak links a user to an IdP by alias and principal. The template sets
`provider.config.principalType` to `SUBJECT` and `nameIDPolicyFormat` to
`urn:oasis:names:tc:SAML:2.0:nameid-format:persistent`. Have the IdP send a persistent
NameID whose value stays with the person through email changes and is never reassigned.
Selecting the persistent format alone does not make an email address permanent.

If the IdP supplies an immutable ID in a SAML attribute, set `principalType` to `ATTRIBUTE`
and `principalAttribute` to the exact outgoing attribute name. For example, merge these
fields into `provider.config` for Microsoft Entra ID.

```json
{
  "principalType": "ATTRIBUTE",
  "principalAttribute": "http://schemas.microsoft.com/identity/claims/objectidentifier"
}
```

In this mode, match `nameIDPolicyFormat` to the IdP's NameID format. Keycloak reads the
identifier directly from the assertion without a fifth mapper. Confirm with the school
that the value is unique, never changes and is never reassigned.

The installer rejects an email-format subject or an attribute principal that uses any
of the four mapped profile claims or a well-known name for an email, display name or user
principal name (UPN). It cannot recognise a custom attribute that holds one of these. Never use
them: they can change or pass to someone else.

### Before an email address is reassigned

A permanent identifier alone does not protect a recycled address. When the new owner first
signs in, Keycloak finds the previous owner's account by email and offers to link to it, and
the new owner can pass the email check. That opens the old LMS account and its roles. **For
every IdP**, an administrator must do all of this before the address goes to someone else:

1. In Keycloak, disable the previous owner's user, sign out its sessions and change or clear
   its email address.
2. Delete that user's identity-provider link for the school's alias with the
   [Admin REST API](https://www.keycloak.org/docs-api/latest/rest-api/index.html)
   (`DELETE /admin/realms/lms/users/<user-id>/federated-identity/<alias>`). This matters most
   when the IdP can only identify users by email, because the old link would match directly.
3. In the LMS, deactivate the previous owner's account or change its email address, so it
   cannot match the reassigned one.

### Microsoft Entra ID

1. Create a non-gallery enterprise application and open **Single sign-on → SAML**. Set
   **Identifier (Entity ID)** to the SP entity ID and **Reply URL** to the ACS. Under
   **SAML Certificates**, select **Sign SAML assertion** or **Sign SAML response and assertion**.
2. Under **Attributes & Claims**, use a permanent ID for **Unique User Identifier (Name ID)**
   and select **Persistent**.
   To use the immutable [objectId claim](https://learn.microsoft.com/en-us/entra/identity-platform/reference-saml-tokens)
   instead, send `user.objectid` and set `principalAttribute` to
   `http://schemas.microsoft.com/identity/claims/objectidentifier`.
   Check the pilot's mail field is populated. Add `email`, `firstName` and
   `lastName` from `user.mail`, `user.givenname` and `user.surname`, with empty namespaces.
   Add a group claim for assigned groups and customize its name to `groups` with an empty
   namespace. The Group ID source sends object IDs. Assign the pilot to the application.
3. Copy **Microsoft Entra Identifier** and **Login URL** and download the active
   **Certificate (Base64)**. [Microsoft SAML settings](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/migrate-adfs-saml-based-sso) · [Group claims](https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-fed-group-claims)

### Okta

1. Under **Applications → Create App Integration**, select **SAML 2.0**. Set **Single sign-on
   URL** to the ACS, **Audience URI** to the SP entity ID and **Name ID format** to
   **Persistent**. **Response** and **Assertion Signature** stay on **Signed**, under
   **Show Advanced Settings**.
2. Create the app, then open **Sign On → Attribute statements** and use **Add expression** for
   each line. The last one sends the groups whose name starts with `LMS`; change it to fit yours.

   | Name        | Expression                                                                                 |
   | ----------- | ------------------------------------------------------------------------------------------ |
   | `email`     | `user.profile.email`                                                                       |
   | `firstName` | `user.profile.firstName`                                                                   |
   | `lastName`  | `user.profile.lastName`                                                                    |
   | `user.id`   | `user.id`                                                                                  |
   | `groups`    | `user.getGroups({'group.profile.name': 'LMS', 'operator': 'STARTS_WITH'}).![profile.name]` |

3. In the settings file, set `principalType` to `ATTRIBUTE` and `principalAttribute` to `user.id`.
   Okta fills the Name ID with the username, which is usually an email address and can change.
   The Okta user ID never does.
4. Assign the pilot under **Assignments**. If you assign a group, people who leave it can no longer
   sign in to the LMS with this button.
5. Under **Sign On**, open the **Metadata URL**. Copy the `entityID`, the HTTP-Redirect
   `SingleSignOnService` location and the signing `X509Certificate`.
   [Okta SAML fields](https://help.okta.com/oie/en-us/content/topics/apps/aiw-saml-reference.htm)

### AD FS

1. Add a claims-aware **Relying Party Trust**. Enter the SP entity ID as the relying party
   identifier and add the ACS as a **SAML Assertion Consumer** endpoint with **POST** binding.
   Permit the pilot through the trust's access control policy.
2. In the claim issuance policy, issue a persistent **Name ID** from a stable identifier.
   For an attribute principal, send the directory's `objectGUID` as a stable string and
   set `principalAttribute` to its outgoing claim name, for example `objectGUID`. Add LDAP
   mappings for **E-Mail-Addresses**, **Given-Name** and **Surname** to the outgoing
   email, given name and surname claim types. For each approved group, use **Send Group
   Membership as a Claim**. Set each mapper's `config["attribute.name"]` to its outgoing
   claim type URI, including the group claim URI.
3. Obtain the issuer, HTTP-Redirect SSO location and public token-signing certificate from
   `https://<federation-host>/FederationMetadata/2007-06/FederationMetadata.xml`. Configure
   the trust to sign assertions. [AD FS SAML settings](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/migrate-adfs-saml-based-sso) · [AD FS claim rules](https://learn.microsoft.com/en-us/windows-server/identity/ad-fs/technical-reference/determine-the-type-of-claim-rule-template-to-use)

### Google Workspace

1. Under **Apps → Web and mobile apps → Add app → Add custom SAML app**, copy the **SSO URL**
   and **Entity ID** and download the **Certificate** on the Google IdP details page.
2. In **Service provider details**, enter the HTTPS **ACS URL** and SP **Entity ID**, set
   **Name ID format** to **PERSISTENT** and choose an immutable value for **Name ID**,
   such as a custom directory attribute containing a permanent user ID. Replace the default
   primary email value. Keep `principalType` set to `SUBJECT`. Google's default signs the assertion.
3. Map **Primary email**, **First name** and **Last name** to `email`, `firstName` and
   `lastName`. Under **Group membership**, select the applicable groups and set **App
   attribute** to `groups`. Turn on the app for the pilot.
   [Google custom SAML apps](https://knowledge.workspace.google.com/admin/apps/set-up-your-own-custom-saml-app)

## Install the connection

Copy [saml-idp.template.json](../deploy/keycloak/saml-idp.template.json) outside the repository.
Fill in these fields in the copy.

| Field                                    | Value                                                                                                                                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `provider.alias`                         | Alias used in the ACS URL                                                                                                                                                  |
| `provider.config.entityId`               | Keycloak SP entity ID registered with the IdP                                                                                                                              |
| `provider.config.idpEntityId`            | Exact IdP issuer from its SAML settings or metadata                                                                                                                        |
| `provider.config.singleSignOnServiceUrl` | IdP's HTTP-Redirect sign-in URL                                                                                                                                            |
| `provider.config.signingCertificate`     | IdP's public X.509 signing certificate, base64 DER on one line with PEM headers and whitespace removed. During a key rotation, list both certificates separated by a comma |

The installer accepts only the template's settings and the principal options above.
It requires `provider.trustEmail` to be `false`, verifies that signature validation and
signed assertions are enabled, and checks for the top-level flow before creating the provider.
Keep `provider.postBrokerLoginFlowAlias` set to `LMS after SSO` and omit
`firstBrokerLoginFlowAlias` to retain the realm's account-link checks. Add the fixed
post-login field to any settings file copied from an older template.
The default `allowedClockSkew` is `"5"` seconds, and the installer accepts up to `"300"`.

Keep the four template mappers and their sync modes. If the school uses different names,
set each `config["attribute.name"]` to a distinct name, including any namespace URI.
The first sign-in imports `email`, `firstName` and `lastName`. The installer sets the
**Groups** target from the alias. Leave `user.attribute` out of that mapper in the file.

Each sign-in through `work-sso` refreshes only `samlGroups.work-sso`. The access token
carries each school's list under `saml_groups`. The API uses only the entry named by the
session's `saml_idp`. For example, [map a group to an LMS role](group-role-mappings.md#map-a-schools-saml-groups)
with `saml:work-sso:Science`. Other schools can use the same name. Keep lists short.
All linked schools' groups count toward the request header limit, even on local logins.

The installer prints the SHA-256 fingerprint of each signing certificate. Compare each
fingerprint with the IdP administrator's copy. An expired certificate or one that expires
within 30 days produces a warning and installation continues.

Configure SMTP under **Realm settings → Email** and enable **Verify email** under
**Realm settings → Login** so the pilot proves ownership of the work address. This setting
affects the whole realm. Keep the default first broker login flow so linking an existing
Keycloak account requires proof of ownership. The first LMS account link requires a verified
email matching exactly one enabled, unlinked person. Subsequent sign-ins use the linked
OIDC subject.

Use Node.js 26 from the repository root. Set the Keycloak base URL and enter a short-lived admin
access token with the `realm-management` roles `manage-realm`, `manage-clients` and
`manage-identity-providers` in the `lms` realm.
**`manage-identity-providers` is as powerful as `platform.manage`.** Grant it
only to administrators you would trust with that permission. They can change which
providers and claims Keycloak trusts through the Admin REST API outside the installer.
Use HTTPS in deployment or `http://localhost:8080` for local development.
The following Bash commands keep the token out of shell history.

```bash
export KEYCLOAK_URL=https://auth.example.org
read -rs -p 'Keycloak admin access token: ' KEYCLOAK_ADMIN_TOKEN
printf '\n'
export KEYCLOAK_ADMIN_TOKEN
node scripts/add-saml-idp.mjs /path/to/filled.json
unset KEYCLOAK_ADMIN_TOKEN
```

The installer creates the provider disabled, attaches its mappers, then enables it. Once
enabled, the provider publishes SP metadata at the ACS URL followed by `/descriptor`, for example
`https://auth.example.org/realms/lms/broker/work-sso/endpoint/descriptor`.

### Recover from a partial installation

If the initial create request reports an existing alias (HTTP 409), stop. Never delete a
provider that existed before this run. Follow these steps when this run created the provider
but did not finish. This can happen if the create request got no response or a later
profile, mapper or provider update failed.

1. In **Identity providers**, confirm the alias belongs to this run and the provider is
   **disabled**. If it is enabled or its history is unclear, stop and check **Events →
   Admin events** before proceeding.
2. Delete only that new, disabled provider. Under the Admin REST base
   `/admin/realms/lms/`, run `DELETE identity-provider/instances/<alias>`.
3. Correct the cause of the failure and rerun the installer with the complete settings file.
   Never enable a partially configured provider by hand.

## Verify with the pilot

1. Check that the SP descriptor's entity ID and POST ACS exactly match the IdP configuration.
   In a private browser window, open the Keycloak account console at
   `https://auth.example.org/realms/lms/account/` on your host. Choose the school, sign in
   as the pilot and complete any email verification or account-link prompt.
2. In the admin console under **Users**, check the email, verified status, first and last
   names and `samlGroups.<alias>` against the pilot's directory record. Sign out and repeat.
   Confirm the same account opens. Try an unassigned user and confirm the IdP denies access.
3. Open `/auth/sign-in?provider=work-sso` on the LMS web app, replacing `work-sso` with
   the school's alias. The app passes `kc_idp_hint=work-sso` to Keycloak in this example.
   Check that the intended account opens with its original permissions.
4. Use a separate, locally assigned admin account to check [two-step sign-in](#two-step-sign-in-after-saml).
   After enrolment, sign in again. A wrong code must leave the code prompt open. A fresh
   correct code must let the admin open an admin page.

## Rotate the IdP signing key

1. Before the IdP switches keys, add the new certificate to **Validating X509 Certificates**
   on the existing provider, next to the old one (comma-separated). Keycloak accepts an
   assertion signed by either.
2. After the IdP signs with the new key and a test sign-in works, remove the old certificate.

Replacing the old certificate first makes every sign-in fail until the IdP switches.

## Automated checks

`pnpm test:scripts` checks the template and runs the installer against a local HTTP stub
without Docker. The [SAML sign-in workflow](../.github/workflows/saml.yml) runs the
`saml-broker` job against the Compose `keycloak` service. Its [test](../scripts/__tests__/saml-broker-test.py)
uses the imported `lms` realm and creates two school realms with separate signing keys.

- Keycloak parses the IdP metadata through `identity-provider/import-config`. The installer
  uses the returned issuer, SSO URL and signing certificate. The test checks the admin event
  for enabling the IdP and verifies the broker's SP metadata, including the SAML 2.0 role,
  entity ID, POST ACS, persistent NameID, signature requirement and four requested attributes.
- The test prepends a dummy certificate to the real signing certificate. A successful login
  checks that Keycloak accepts a signature from the second certificate during rotation.
  An HTTP client completes the signed SAML login and exchanges the `lms-web` authorization
  code using PKCE. It checks that the federated link uses the assertion's persistent NameID,
  then checks the names, mapped email, unverified status and four imported groups.
  The API's token verifier must return `saml:test-school:Science` and keep the school
  name `/Admins` separate from the Keycloak path `/Admins`.
  The test marks the fixture email verified and removes one upstream group. A second sign-in
  must retain the same OIDC subject, return the verified status and drop the removed group.
- The test links both schools to the same account. It refreshes each session after a
  sign-in through the other school. The API must return only the session school's groups.
- A school group named `lms-admin` grants no realm role and triggers no code prompt. A local
  role assignment forces setup. Fresh brokered sign-ins must put `otp` in the access token's
  `amr` array after a correct code and issue no authorization code for a wrong one.
  Removing the role leaves the code prompt in place, but that code puts no `otp` in `amr`.

The job repeats the group checks after upgrading the realm. The pilot covers the school's
IdP, email delivery and the actual LMS account link.
