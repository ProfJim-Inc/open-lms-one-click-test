# Sign in with LDAP or Active Directory

Keycloak checks passwords against the directory. The apps still use OIDC with the public
`lms-web` client and PKCE. The directory stays read-only. Change passwords and profiles there.

Before the first sign-in, [provision the person](scim.md) or add them in the LMS. The verified
email in the token must match exactly one enabled, unlinked person. Keycloak groups can
[grant LMS roles through mappings](group-role-mappings.md).

## Connect the directory

The one-click image and development Compose stack import the `lms` realm on first start.
If your Keycloak has no `lms` realm, use **Create realm → Browse** in the admin console to
import [lms-realm.json](../deploy/keycloak/lms-realm.json) once. Check that the `lms-web`
redirect URIs and web origins match your web app.

Use **LDAPS** (normally port 636) in production. The hostname must match the server certificate.
For a private CA, mount its PEM certificate in `/opt/keycloak/conf/truststores/` on each
Keycloak instance and restart Keycloak. Check [Keycloak's truststore settings](https://www.keycloak.org/server/keycloak-truststore)
if the connection fails. A simple bind over plain LDAP exposes passwords on the network.

Run the installer from a trusted machine with Node 26. Supply these environment variables
through your secret manager or a private shell. Keep the connection details, credentials
and token out of version control and logs.

| Variable                               | Value                                                                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `KEYCLOAK_URL`                         | Keycloak's HTTPS base URL, without `/realms/lms`                                                                            |
| `KEYCLOAK_ADMIN_TOKEN`                 | Short-lived admin access token with `manage-realm` and `manage-users` permissions for `lms`                                 |
| `LDAP_CONNECTION_URL`                  | LDAPS URL reachable **from Keycloak**                                                                                       |
| `LDAP_BIND_DN`, `LDAP_BIND_CREDENTIAL` | Distinguished name and password of a service account with read access to both subtrees                                      |
| `LDAP_USERS_DN`, `LDAP_GROUPS_DN`      | Base DNs for people and groups. Scope these to the entries you want to import                                               |
| `LDAP_VENDOR`                          | `openldap` (default) or `ad`                                                                                                |
| `LDAP_TRUST_EMAIL`                     | Defaults to `false`. Set to `true` only if the directory verifies ownership of `mail` and users cannot change it themselves |

For Active Directory, set `LDAP_VENDOR=ad` and use a URL such as `ldaps://dc.example.test:636`.
Use the service account's full DN, for example `CN=reader,CN=Users,DC=example,DC=test`.
The search bases can be parent OUs such as `OU=People,DC=example,DC=test` and
`OU=Groups,DC=example,DC=test`. Both include entries in child OUs.

With Trust Email off, configure email verification in Keycloak before linking LMS accounts.
For example, configure SMTP and enable **Realm settings → Login → Verify email**.

```sh
node scripts/apply-ldap.mjs
unset KEYCLOAK_ADMIN_TOKEN LDAP_BIND_CREDENTIAL
```

The installer creates `lms-ldap` from the [federation template](../deploy/keycloak/ldap.json),
syncs groups, runs a full user sync and prints the provider ID and counts. Check the counts
against the two subtrees. The installer refuses to overwrite an existing provider of that name.
If setup stops partway through, inspect **lms → User federation → lms-ldap**. Finish the
configuration there, test the connection and authentication, then repeat the syncs below.
Rotate the bind password in the same screen.

## Settings to check in Keycloak

| Setting               | OpenLDAP                    | Active Directory                               |
| --------------------- | --------------------------- | ---------------------------------------------- |
| Vendor                | Other                       | Active Directory                               |
| Username / RDN / UUID | `uid` / `uid` / `entryUUID` | `sAMAccountName` / `cn` / `objectGUID`         |
| User object classes   | `inetOrgPerson`             | `person,organizationalPerson,user`             |
| User filter           | None                        | `(objectCategory=person)` to exclude computers |
| Group object class    | `groupOfNames`              | `group`                                        |

Both use subtree search, simple authentication, `READ_ONLY` edit mode, **Import users** on
and **Sync registrations** off. The attribute mappers read `mail`, `givenName` and `sn` into
email, first name and last name. For AD, the installer replaces the generated full-name
mapper and keeps the MSAD account controls mapper.

AD accounts disabled through `userAccountControl` cannot sign in. With this read-only provider,
an enabled account marked **User must change password at next logon** (`pwdLastSet=0`) also
cannot sign in. Keycloak reports invalid credentials and does not add an `UPDATE_PASSWORD`
action. Change the password in AD before trying again.

The read-only group mapper uses `cn` for the group name and looks up direct membership by
user DN in `member`. Groups appear at the realm root. Two groups with the same `cn` under
`LDAP_GROUPS_DN` count as one group, even in different OUs. Anyone who can add members to
either can grant its mapped role. Keep the base narrow and import only the groups you map.

To verify setup, inspect a synced user's profile and groups under
**Users**, then sign in to the web app with their directory username and password.

If an LMS role asks for a [code from an authenticator app](deploy.md#enrol-an-authenticator), a directory account
sets up the app at its first sign-in after the role, like an account with a Keycloak password. Whoever
knows the directory password at that moment can set it up, so give the role when the person is about
to sign in.

## Sync schedule

Keycloak syncs changed users every hour (3,600 seconds) and all users daily (86,400 seconds).
Adjust both periods under **User federation → lms-ldap → Synchronization settings**.
For new groups, open **Mappers → groups** and sync LDAP groups to Keycloak. The mapper leaves
existing groups in place when they disappear from LDAP. Use **Sync all users** on the provider
after changing attribute mappings. If a person moves between OUs within the users search
base, run a full sync. The same AD `objectGUID` keeps the same Keycloak user ID. Check sync
results for failed imports.

## Test without a live directory

`node --test scripts/__tests__/ldap.test.mjs scripts/__tests__/ldap-ad.test.mjs` checks the template, Admin REST
requests, certificate generation, failure cleanup and rejected sign-ins without Docker.

Run the integration tests with Docker Compose, Node 26, OpenSSL, curl and jq.

- `bash scripts/__tests__/ldap-test.sh` runs the OpenLDAP fixture (GitHub Actions job `ldap-sign-in`).
- `bash scripts/__tests__/ldap-ad-test.sh` builds a disposable Samba AD domain controller from Debian
  packages (job `ldap-ad-sign-in`). It checks LDAPS with an unrelated CA and the issuing CA,
  nested OUs, computer exclusion, group membership, account controls and a move between OUs.

Each test creates its own Compose project, generated passwords and disposable OIDC client.
Only the test client gets the password grant.
