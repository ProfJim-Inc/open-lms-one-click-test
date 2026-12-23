# Provision people and groups with SCIM 2.0

Use the LMS API address followed by `/scim/v2`, for example
`https://lms.example.org/scim/v2`. The directory needs HTTPS access to this address.
Keep the admin routes private. The directory sends `Authorization: Bearer <token>` on every
request, including discovery.

If a proxy terminates TLS or adds a path prefix, set `SCIM_BASE_URL` on the API to the address
the directory uses, for example `https://lms.example.org/api/scim/v2`. The proxy should forward
that path to `/scim/v2` on the API. This setting controls the links returned in `Location`,
`meta.location` and member references. Leave it empty to use the incoming request address.

Set the same value on the web app, and **Settings > Sign-in** shows the address to copy into the
directory. Compose passes it to both from `.env`, and Helm from `config.SCIM_BASE_URL`.

SCIM provisions accounts. People still sign in through OpenID Connect. For the first sign-in,
the verified email from the sign-in provider must identify exactly one unlinked, enabled person
in the installation. The LMS then remembers the OIDC subject separately from the directory's
SCIM `externalId`.

## Issue and rotate a token

As an IT admin with `platform.manage`, set `ADMIN_ACCESS_TOKEN` to your usual LMS access token
and call `POST /admin/scim/tokens` on the API. The label is optional. Use a descriptive name
for the connection.

```sh
API=https://lms.example.org
curl --fail-with-body "$API/admin/scim/tokens" \
  -H "Authorization: Bearer $ADMIN_ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"label":"Directory sync"}'
```

The `201` response includes `id` and `token`. Save the ID for revocation and put the token
straight into the directory's secret store. This is the only time the API returns the token.
Set `SCIM_TOKEN` to that value to test the connection.

```sh
curl --fail-with-body "$API/scim/v2/ServiceProviderConfig" \
  -H "Authorization: Bearer $SCIM_TOKEN"
```

Expect `200` and `patch.supported` set to `true`. A missing, invalid or revoked token gets `401`.
For a routine rotation, issue a second token, switch the directory and test it. With the admin
access token, `GET /admin/scim/tokens` lists IDs, labels, creation, last-use and revocation times.
`DELETE /admin/scim/tokens/{id}` revokes the old token and returns `204`. Revoke a leaked token
immediately. See [the token decision](adr/0002-scim-tokens.md).

## Connect a directory

Start with one test user and one group. Check the email against the sign-in provider, change
the user's display name, add and remove a membership, then disable and re-enable the account.
Check these results in the LMS before expanding the assignment.

### Okta

1. Add a [private SCIM integration](https://developer.okta.com/docs/guides/scim-provisioning-integration-connect/)
   with the **SCIM 2.0 Test App (Header Auth)** template.
2. Under **Provisioning → Configure API Integration**, enable API integration. Set the base URL
   to the LMS SCIM address. For the custom header value use `Bearer <token>`. Test the API
   credentials and save.
3. Under **To App**, enable create, update and deactivate. Leave password sync off. Map
   `userName` and work email, then assign the test user. Use **Push Groups** for memberships
   after assigning the members to the app.

### Microsoft Entra ID

1. Create a [non-gallery enterprise application](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/use-scim-to-provision-users-and-groups).
   Open **Provisioning** and select automatic provisioning. An internal-only installation can
   use the [on-premises provisioning agent](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/on-premises-scim-provisioning).
2. Set **Tenant URL** to the LMS SCIM address and **Secret Token** to the raw token. Test the
   connection and save.
3. Under **Mappings**, match users on `userName` and groups on `displayName`. Map the object ID
   to `externalId`, the work address to `emails[type eq "work"].value` and account status to
   `active`. Remove unsupported mappings. Limit scope to assigned users and groups. Assign a
   test user, run **Provision on demand**, check the provisioning logs and start provisioning.

### Keycloak

[Keycloak's SCIM API](https://www.keycloak.org/docs/latest/server_admin/#_managing_scim)
receives changes into a realm. Enabling it alone will not send changes to the LMS. If another
directory manages the realm, point that directory's provisioning client at the LMS as well.
When Keycloak is the source, use a separate outbound connector or bridge. The development
Compose stack does not include one. For a bridge that reads the realm over SCIM, follow these steps.

1. In Keycloak 26.8, enable **SCIM API** under **Realm settings → General**. Use
   `https://keycloak.example.org/realms/{realm}/scim/v2` as the bridge's source.
2. For source access, create a confidential client with a service account. Map `query-users`,
   `query-groups` and `view-users` from `realm-management` to the client scope and service
   account. Set the access token audience to the realm's SCIM URL. The bridge uses the
   client credentials grant to read the realm.
3. Set the bridge's destination to the **LMS** SCIM address and use the LMS bearer there.
   Map the source `id` to `externalId`. Copy `userName`, work email, name and `active`.
4. Sync users first. Resolve each member to the LMS user ID before pushing groups. Test both
   a new account and a disabled account, then enable scheduled sync.

### OneLogin

For [OneLogin](https://onelogin.service-now.com/kb?id=kb_article_view&sysparm_article=KB0013904),
use a SCIM v2 Core provisioner. Enter the base URL without `/Users` and the raw SCIM bearer
token, enable provisioning and map only the fields below.

## Supported attributes

| Resource | Attribute             | How the LMS uses it                                                                                                           |
| -------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Both     | `id`, `meta`          | Read-only LMS ID and resource metadata.                                                                                       |
| Both     | `externalId`          | Optional case-sensitive directory ID, unique within the organisation for that resource type.                                  |
| User     | `userName`            | Required. Unique within the organisation, ignoring case. May differ from the email.                                           |
| User     | `emails`              | One work address (`value`, `type: "work"`, `primary: true`). If absent on creation, `userName` must be an email.              |
| User     | `displayName`, `name` | Display name and the `givenName`, `familyName` and `formatted` parts of the name.                                             |
| User     | `active`              | `false` disables sign-in. `true` re-enables the account. Prefer booleans. The string `"False"` is accepted too.               |
| Group    | `displayName`         | Required. Unique within the organisation, ignoring case.                                                                      |
| Group    | `members`             | Send an array of objects with the LMS user ID in `value`. Responses include `type` and `$ref`. Nested groups are unsupported. |

## Requests and filters

Use `application/scim+json` and keep bodies within 1 MB. The API also accepts
`application/json`. `GET /ServiceProviderConfig` describes capabilities. `GET /ResourceTypes`
and `GET /Schemas` list the types and attributes. Append a type name or schema URI to read one
definition. Both lists ignore pagination and refuse filters.

For `/Users` and `/Groups`, use `GET` to list or `POST` to create. Append `/{id}` to read,
replace (`PUT`), change (`PATCH`) or delete a resource. Single resources include a location
and an ETag matching `meta.version`. Send that ETag in `If-Match` on `PUT`, `PATCH` or `DELETE`
to avoid overwriting a newer change. A stale version returns `412`. Read the resource again
before retrying. Bulk operations, sorting and password changes are unsupported.

Supply one equality expression in the URL-encoded `filter` query parameter. Only `externalId`
is case-sensitive. An unsupported expression returns `400 invalidFilter`.

| Collection | Supported examples                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `/Users`   | `userName eq "sam"`, `externalId eq "A123"`, `emails[type eq "work"].value eq "sam@example.org"` |
| `/Groups`  | `displayName eq "Support"`                                                                       |

Use one-based `startIndex` and `count` (default 50, maximum 100). The response includes
`totalResults`, `startIndex`, `itemsPerPage` and `Resources`. Use `count=0` for the total only.

On list, individual `GET`, `POST`, `PUT` and `PATCH` responses, use either `attributes` to select
fields or `excludedAttributes` to omit them. For example, request
`/Users?attributes=userName,name.givenName` or `/Groups?excludedAttributes=members`.
Each resource keeps `id`, `schemas` and `meta`. Its version covers the full resource, including
fields omitted from the response.

## What changes in the LMS

The directory can find existing people and groups in the token's organisation, including
those added by hand. Look up a person before creating them. A duplicate username, email or
directory ID returns `409 uniqueness`. A person's email is fixed after their first sign-in.
The last active IT admin cannot be deactivated.

When another change holds what a request needs, the answer is `503` with `Retry-After`. Nothing was
written: send the same request again.

A `PATCH` to `name` leaves `displayName` unchanged. Removing `displayName` clears it even when
`name` is present. Removing the required work email returns `400 mutability`. To change the
address before first sign-in, replace it in one operation.

Setting `active` to `false` leaves a user discoverable. For example, Entra can disable an
account with this pathless `PATCH /Users/{id}` request body.

```json
{
  "schemas": ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
  "Operations": [{ "op": "Replace", "value": { "active": false } }]
}
```

`DELETE /Users/{id}` deactivates the account and hides it from SCIM while keeping learning
history. To restore it, send `POST /Users` again. If the account had an `externalId`, send
that same directory ID. Otherwise, omit `externalId` and send both the original `userName`
and the original email.

SCIM can manage its own memberships in any group. A person added manually or by a rule can
still appear after SCIM removes them. `PUT` replaces the SCIM membership list, so
omitting `members` clears that list. Only groups created by SCIM can be renamed or deleted by
SCIM. Deleting a group removes all of its memberships and leaves the people in place. A group that
an enrolment rule or a learning path uses is not deleted: the answer is `409` until an admin deletes
the rule, or no longer assigns the path to the group.

## How this is tested

The `scim` job in [scim.yml](../.github/workflows/scim.yml) runs
[the replay](../scripts/__tests__/scim-test.py) on a fresh Compose stack with Postgres and Keycloak.
The first admin signs in with a password and a one-time code and issues two tokens. The
script replays documented Microsoft Entra ID and Okta requests for separate sets of people
in one organisation. It checks account linking, group membership, refused writes and a
repeat sync. After deactivation, Keycloak still authenticates the person, but the LMS
refuses both their existing token and a new one. Reactivation restores the same account.

We have not tried a real Microsoft Entra ID or Okta tenant yet. For example, the LMS
returns `200` with the group after a membership change. Microsoft's examples show `204`
with no body. The replay cannot tell us how a live client handles that difference.
