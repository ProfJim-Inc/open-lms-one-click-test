# 0002: One organisation per SCIM bearer token

## Decision

An IT admin with `platform.manage` uses their normal sign-in to issue, list and revoke
credentials at `/admin/scim/tokens`. Each token belongs to the admin's organisation. Every
request under `/scim/v2`, including discovery, takes its organisation from the token record.
The same token cannot sign a person in or manage tokens.

The API generates 32 random bytes per secret. The bearer includes a public UUID for lookup.
The create response returns the bearer once. Postgres stores its SHA-256 digest alongside the
UUID, organisation, optional label and creation, last-use and revocation times. On each request
the API compares digests in constant time and checks revocation. It records successful use.

## Why

- Provisioning runs unattended. A directory can store a bearer credential without a person's
  session or a second OAuth client registration.
- A database reader cannot use the stored digest as the credential. The secret is uniformly
  random, so a fast digest is appropriate here.
- A database lookup per request lets every API instance see a revocation immediately. Multiple
  live tokens allow a directory to switch credentials without pausing provisioning.

## Consequences

Anyone holding a live token can provision users and groups in that organisation. Use HTTPS,
keep the bearer in the directory's secret store and revoke it if lost. Tokens have no scheduled
expiry. For [rotation](../scim.md#issue-and-rotate-a-token), issue a replacement, test it and
then revoke the old token. Revocation retains the row for audit.

Token creation and revocation record the admin as a `person` actor and the token UUID as target.
Directory changes record `scim_token` in `actor_type` and the token UUID in `actor_id`, so the
audit log can distinguish integrations without retaining a secret. Credentials in the same
organisation share the SCIM source. Issuing a second token does not split ownership of people,
groups or memberships.
