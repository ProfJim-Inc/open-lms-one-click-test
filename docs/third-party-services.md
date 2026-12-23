# Services the install runs

`scripts/check-licenses.mjs` covers npm packages only. These are the container images the
Compose setup runs, with their licences. Check this list whenever an image changes.

| Service             | Image                              | Licence                 | Why this one                                                                          |
| ------------------- | ---------------------------------- | ----------------------- | ------------------------------------------------------------------------------------- |
| Database            | `postgres:17`                      | PostgreSQL (permissive) |                                                                                       |
| Cache, queues       | `valkey/valkey:9`                  | BSD-3-Clause            | Redis 7.4 moved to RSAL/SSPL (Redis 8 added AGPL as a third option); Valkey stays BSD |
| File store (S3 API) | `chrislusf/seaweedfs:4.59`         | Apache-2.0              | MinIO's community images stopped in 2025 and the repo is archived                     |
| Sign-in, SSO, SCIM  | `quay.io/keycloak/keycloak:26.8.4` | Apache-2.0              |                                                                                       |
| HTTPS (optional)    | `caddy:2.11.9`                     | Apache-2.0              | Gets and renews its own certificates                                                  |

The `ldap-test` profile also uses `osixia/openldap:1.5.0` for a disposable directory.
[OpenLDAP](https://www.openldap.org/software/release/license.html) uses the OpenLDAP Public
License and the [image scripts](https://github.com/osixia/container-openldap/blob/v1.5.0/LICENSE)
use MIT.

## Services outside the install

None is called until an IT admin sets it up. Each is the customer's own account, under that
provider's terms.

| Service                                   | Called when                                                                                     |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| OpenAI, Anthropic, Google or Azure OpenAI | An IT admin saved a key for it, and checks it or puts it in use ([AI provider](ai-provider.md)) |
