# MCP server (8.1–8.5)

Learners can use their LMS from AI assistants such as Claude and ChatGPT. The API serves the
[Model Context Protocol](https://modelcontextprotocol.io) at `POST /mcp`, so an assistant can
ask who the learner is, read their profile, and check their enrolled courses and progress.

The tools are not written separately. They are the API's own read routes, flagged with one line.
Each tool call runs through the same route steps as the HTTP request, so a tool can't skip
sign-in or an access rule.

## Request flow

```
 Assistant (Claude, ChatGPT)
        │  POST /mcp   Authorization: Bearer <access token>
        ▼
 /mcp: sign-in, assistant verifier and learner lookup    no token → 401 + WWW-Authenticate: Bearer
        │                                          stranger, deactivated → 403
        ▼
 body: the API's JSON parser, 1 MB                 too large → 413, bad JSON → 400
        │
        ▼
 McpServer (SDK; stateless, one per request)
        │
        ├─ tools/list → flagged routes the caller's access allows
        │
        └─ tools/call → the route's own steps, run as the caller:
                 verified learner → access rule → params/query (zod) → handler → response shape
                        │
                        ├─ ok    → the response JSON as text content
                        └─ error → tool error: { error: { code, message, details?, requestId } }
```

Code: `apps/api/src/mcp/` (endpoint, server, tool list, tool call, the switch) and the `mcp`
flag in `apps/api/src/http/route.ts` and `http/mcp-flag.ts`.

- **Transport:** Streamable HTTP, stateless, with JSON answers. There is no session store, so
  any API instance can answer any request. `GET` and `DELETE /mcp` answer 405 after sign-in,
  since a stateless server has no stream to open or session to end.
- **Origin:** checked first, before sign-in, against `MCP_ALLOWED_ORIGINS` (see the switch
  below), as the MCP spec requires against DNS rebinding. A request whose `Origin` is not on
  the list gets 403 with a JSON-RPC error. A request with no `Origin` passes: assistants'
  connectors call from their servers, and browsers always send one on a cross-site POST. The
  check is ours (`apps/api/src/mcp/origin.ts`), not the SDK's `enableDnsRebindingProtection`,
  which is deprecated and skips an empty list.
- **Body:** read after sign-in by the same reader as the routes: 1 MB at most, JSON only.
  A JSON array (a JSON-RPC batch) gets 400 with `-32600` Invalid Request before the SDK sees
  it: the current MCP spec dropped batching, and one POST must not fan out into many calls.
- **Server:** the SDK's `McpServer`. Each request registers only the tools its caller may call,
  each with its route's `params` and `query` zod schemas as one input schema.
- **Tool calls:** a call's arguments fill the route's path params (by name) and its query (the
  rest). The SDK checks them with the route's schemas, then the route checks them again as it
  checks any request.
- **Errors:** a refusal or failure from the route comes back as an MCP tool error carrying the
  API's error code and the request id. It never carries a stack trace or SQL. An unknown tool,
  or one the caller may not call, is a tool error saying it was not found. Arguments the schemas
  refuse get the SDK's own tool error.
- **Logs** (`apps/api/src/mcp/events.ts`): ids, codes, counts and the reason for a failure,
  never arguments, results, names, emails or tokens. A reason is what the API logs for any
  failed request: it leaves out SQL and values, and names a person by subject only. A fault of
  ours (5xx) is logged as an error, with where it happened. One line each:
  - `mcp tool call`: tool name, caller id, request id, status, and the error code and reason
    on failure;
  - `mcp tools listed`: caller id, request id and the number of tools offered;
  - `mcp sign-in refused`: the request id, the error code and the reason, such as a token
    with no email or sign-in keys that could not be fetched;
  - `mcp origin refused`: the request id and the origin's host, never a path or query;
  - `mcp batch refused`: caller id and request id;
  - at start-up, `mcp endpoint on at /mcp` or `mcp endpoint off`.

  The usual request line for `POST /mcp` is written too.

## Connector setup

Choose [Claude (8.3)](../connect-claude.md) or [ChatGPT (8.4)](../connect-chatgpt.md).
These guides require a release with assistant OAuth and `scripts/register-mcp-client.mjs`.
The install administrator registers each client once. Every learner grants access individually.
[Install Open LMS](../deploy.md#ai-assistants-mcp) has the same steps in short.

1. Confirm that the assistant provider may receive the learner data listed below. Keep
   `MCP_ENABLED=false` on air-gapped installations or where external sharing is forbidden.
2. Set `OIDC_ISSUER` to the public realm issuer, such as `https://id.example.org/realms/lms`.
   Set `MCP_RESOURCE_URL=https://learn.example.org/mcp` with the installation's own HTTPS host.
   This exact URL is the token audience and the address to enter in either assistant.
3. Route `/mcp` and `/.well-known/oauth-protected-resource/mcp` to the API at that host.
   Preserve the request path, Authorization header and response WWW-Authenticate header.
   The provider must reach the API, issuer discovery and token endpoint. The learner's
   browser must reach the sign-in page. Keep administrative endpoints private.
4. For the guide's registration command, use a trusted admin environment at the repository
   root with the same issuer and resource settings. Supply a short-lived realm administration
   token as `KEYCLOAK_ADMIN_TOKEN` via a secret manager. Clear it after registration.
   Never give it to learners, the assistant or the running API.
5. Enable `MCP_ENABLED=true` on the API and apply the configuration. As a signed-in web user,
   check that `GET /me/mcp-connection` returns the expected `url` and `enabled: true`.
   Without a token, `POST /mcp` should return 401 with a discovery challenge. Fetch the
   metadata URL and verify that `resource` matches the public MCP URL and
   `authorization_servers` includes the issuer. Stop on a mismatch.
6. An admin opens **Settings → MCP** in the LMS. **Organisation access**, **ChatGPT** and
   **Claude** start on. Switch off what the organisation does not allow.

## Tools

| Tool                      | Route                       | What the assistant gets                                               |
| ------------------------- | --------------------------- | --------------------------------------------------------------------- |
| `get_current_user`        | `GET /me`                   | The learner's name, email, organisation, roles, permissions           |
| `get_my_learning_profile` | `GET /me/profile`           | Job role, teams, level and target per skill, and weaknesses           |
| `list_my_courses`         | `GET /me/courses`           | Enrolled courses, availability, status and a cursor for the next page |
| `get_course`              | `GET /me/courses/:courseId` | One course, its completion rule and attempt, without a launch URL     |
| `get_my_progress`         | `GET /me/progress`          | Counts by status or a single course with `?courseId=<uuid>`           |

**Breaking change.** Refresh `tools/list` and update saved calls from `whoami` to
`get_current_user` and from `my_profile` to `get_my_learning_profile`. The old names have
no aliases. The HTTP routes and response formats are unchanged.

### Reading a learner's courses

For “How far am I through onboarding?”, call `list_my_courses` first. Pass its `nextCursor` as
`cursor` until the course is found or the cursor is null. The default page size is 25 and
`limit` accepts 1–100. Use `course.id` for `get_course` or for a single-course progress read.
The caller's token determines the learner and organisation. Neither can be supplied as a tool argument.

`get_my_progress()` counts all visible enrolments in one query, including completed
courses that were later unpublished. Removed enrolments are excluded. The counts are
`total`, `notStarted`, `inProgress` and `completed`. Retries count once. With `courseId`,
the same API returns `courseId`, `state`, `completedAt` and `attempt`. An unstarted course has
a null attempt. An attempt includes progress from 0 to 1 and time spent in seconds. Use the
course state for completion because a video can meet its completion threshold below 100%.
These reads neither launch a course nor change its progress.

## Simulated assistant sign-in (8.3 and 8.4)

Run `pnpm --filter @open-lms/api test src/mcp/__tests__/assistant-oauth.test.ts`.
The official MCP client follows the LMS challenge to protected-resource metadata and a
loopback authorization server. The fixture simulates a signed-in learner granting consent
to each pre-registered client. It checks the redirect, scope and S256 proof before exchanging
a single-use code for a signed access token. The LMS verifies that token with the test issuer's
public keys over HTTP.

The suite lists and calls all five tools, denies access to courses belonging to a peer and
another organisation, and checks enrolment and attempt rows in a migrated PGlite database.
It also exercises anonymous calls, web and assistant token boundaries and the disabled
endpoint. Live sign-in, consent and callback handling in each real connector still require
manual verification.

## Adding a tool

Add `mcp` to a read route. Nothing else is needed:

```ts
api.route({
  method: 'get',
  path: '/me/profile',
  access: 'signed-in',
  response: LearnerProfile,
  mcp: {
    name: 'get_my_learning_profile',
    description: "The signed-in learner's own learning profile…",
  },
  handler,
});
```

- Use verb-first snake_case. Use `get_` for one resource and `list_` for a collection.
  Make the caller's scope clear in the name when the result is personal.
- The server advertises these LMS reads as read-only, non-destructive, idempotent and
  limited to LMS data. These hints do not grant access. Keep permission checks on the route.
- Write the description for the assistant: say what the tool returns and when it helps.
- The tool's arguments are the route's `params` and `query`, which must be `z.object`s so the
  SDK can list their fields.
- The tool shows only to callers the route's `access` allows.
- The app refuses to start when a flag breaks a rule:
  - only `get` routes may carry `mcp`;
  - `access` must not be `public`;
  - the only parameterised path allowed is the signed-in course read above, with the shared
    `CourseParams` schema and no query fields that could shadow the ID;
  - tool names match `^[a-z][a-z0-9_]{2,63}$` and are unique;
  - with MCP on, `params` and `query` are `z.object`s.
- `apps/api/src/__tests__/app.test.ts` lists the tools, so adding one is a deliberate change there too.

Course and protocol integration tests live in `apps/api/src/mcp/__tests__/` alongside the shared MCP client.

## The switch (8.5)

`MCP_ENABLED` is off by default, and only `true` turns it on. When it's off, `/mcp` isn't
mounted, and it answers the normal 404. Nor is the MCP SDK loaded: `endpoint.ts` imports
`answer.ts`, the one module that uses it, only when it mounts `/mcp`. Set it in `.env` or in
the compose file's `api` environment. An air-gapped install leaves it off.

A missing or bad MCP setting never stops the API. With `MCP_ENABLED=true` and no usable
`MCP_RESOURCE_URL` or `OIDC_ISSUER`, for example after an upgrade from a version that did
not need them, the API starts with `/mcp` and its discovery document off. It writes one
error line that names the setting, and `/ready` shows `"mcp": false` among its checks while
staying ready (200). With good settings, or with MCP off, `/ready` does not list it.

`MCP_ALLOWED_ORIGINS` lists the browser origins `/mcp` answers, comma-separated and exact
(`scheme://host[:port]`). It is empty by default, which refuses every request that carries an
`Origin`. Add an origin only for a browser-based client the install trusts; connectors and
command-line clients send none.

## Organization access

The installation switch is the upper limit. A missing organization policy preserves the
previous behavior for an enabled installation. It permits both registered clients. When
the server is off or its configuration is invalid, no organization can enable the endpoint.

| Route                    | Caller             | Behavior                                                                                                                             |
| ------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /admin/mcp`         | `platform.manage`  | Returns the installation state and URL, plus the saved organization and client switches and version.                                 |
| `PATCH /admin/mcp`       | `platform.manage`  | Accepts only `enabled`, `chatgpt`, `claude` and the current `version`. A stale write returns 409. An unavailable server returns 403. |
| `GET /me/mcp-connection` | Signed-in web user | Returns a URL only if the server, organization and at least one provider are enabled.                                                |

Only the signed-in admin's organization is editable. The database rechecks permission
and writes the policy and audit event together. The audit event names changed fields.
Clients keep their saved preferences when the organization switch is off.
Saving the same preferences at the current version leaves the version and audit log unchanged.
During rolling upgrades, wait until every API replica enforces the policy before changing access.

Every assistant request checks the verified client and current policy, including requests
using a previously issued token. A denied request cannot link a first-time account.
Disabling access blocks new requests. It does not revoke the provider grant or remove
data already shared. Discovery remains public on an enabled installation.

## Risks of turning it on

- **What reaches the assistant:** whatever the learner's assistant asks for, its provider
  receives. Through `get_current_user` and `get_my_learning_profile` that is the learner's name, email, organisation,
  roles, job role, teams, and skill levels, targets and gaps. Course tools also share enrolments,
  course metadata, link host, attempt IDs, timestamps and progress. Turn MCP on only where that may
  leave the install for the assistants learners use.
- **Token isolation.** The assistant receives a bearer token for the exact MCP resource.
  A normal web token is refused here. The API rejects assistant grants on normal signed-in
  routes, even when a token also names the web audience. Existing web clients retain their
  normal issuer, access-token and audience checks.

## Assistant authorization (8.3 and 8.4)

The install administrator registers each connector with the sign-in server. The API does
not host a sign-in page, accept passwords or issue tokens.

1. Set `OIDC_ISSUER` to the realm issuer, `OIDC_AUDIENCE` to the existing web audience and
   `MCP_RESOURCE_URL` to the public HTTPS address ending in `/mcp`. HTTP is allowed for
   loopback tests only. The API never derives these addresses from forwarded headers.
   `OIDC_ISSUER` must be set explicitly: an issuer
   [discovered at start-up](../deploy.md#optional-issuer-discovery-at-startup) is not
   advertised to assistants.
2. In a trusted admin shell, supply the realm admin bearer token through
   `KEYCLOAK_ADMIN_TOKEN` only during registration. Run
   `node scripts/register-mcp-client.mjs --client <client-id> --redirect <exact-callback>`
   once for each provider. Use `lms-claude` or `lms-chatgpt`. The script creates the
   `mcp:read` scope and a public authorization-code client with S256 PKCE and consent,
   named "Claude" or "ChatGPT" on the consent screen.
   Its tokens always carry the `email` scope: the API links an invited person on their
   first sign-in by the verified email in the token, and without it a learner who connects
   an assistant before opening the LMS is told that no account matches.
   Keycloak refuses a whole sign-in when it asks for a scope the client does not have, so
   the client also gets two optional scopes: `offline_access`, which Claude adds to get a
   refresh token, and `profile`, which ChatGPT asks for with the other OpenID Connect
   scopes. Offline sessions keep the realm's limits
   ([session length](../deploy.md#session-length)).
   A different existing configuration stops registration for administrator review.
   The web client must never be granted this scope.
3. Route the MCP endpoint and its discovery URL to the API. Set `MCP_ENABLED=true`.
   A request without credentials receives a 401 Bearer challenge pointing at
   `/.well-known/oauth-protected-resource/mcp`. The metadata gives the install's name
   (`LMS_NAME` with "LMS" after it, else "Open LMS", which an assistant can show for the connector), resource, issuer and scope. The assistant discovers the issuer, sends the learner to sign in
   and asks for consent. The client exchanges the authorization code using its verifier.
   Assistants look for the sign-in server's details at
   `/.well-known/oauth-authorization-server/realms/lms` on the sign-in host first. Keycloak has
   nothing there. Where the proxy sends that address to the API, the answer is Keycloak's own
   addresses with `/mcp/register` as the place to get a client ID. That endpoint creates
   nothing: it matches the callback to an assistant and returns `lms-claude` or `lms-chatgpt`,
   already registered in step 2, or refuses. Keycloak still checks the exact callback, signs
   the learner in and issues the token. Without that route, the assistant reads Keycloak's own
   document and someone types the client ID. An issuer that is not a Keycloak realm gets
   neither address.
4. The API checks the signature, issuer, token type, expiry, subject, exact single
   resource audience, registered client ID in `azp` and `mcp:read` scope. The verified
   learner goes through each tool's normal access checks. An assistant cannot select a
   different principal. Callers of the existing manual token flow must switch to an
   assistant token before upgrading an enabled deployment.

### Roles and sign-in groups

An assistant sign-in reads the roles already stored for the person. It never syncs
[sign-in groups](../group-role-mappings.md).

- **Why:** only the web client (`lms-web`) has the groups mapper, so an assistant token never
  carries groups. The web sign-in reads a token without groups as "this person is in no
  groups" and withdraws the roles a group mapping gave them. If `/mcp` did the same, every
  assistant call would remove those roles and write an audit record, and the next web request
  would give them back with another.
- **How:** `/mcp` loads the person with `loadAssistantPrincipal`
  (`apps/api/src/auth/principal.ts`), which reads them by subject alone. The web routes keep
  `loadPrincipal`, which follows the groups in the token. Anything else that wires
  `assistantAccess` must pass the assistant loader too.
- **Not the mapper:** the groups mapper is deliberately left off the assistant clients. It
  would send the person's group names to the assistant's provider.
- **What follows:** a change in someone's group membership reaches their assistant after
  their next web sign-in. Someone whose first sign-in is from an assistant holds no mapped
  roles until then. Editing or deleting a mapping still withdraws its roles at once.

The signed-in learner reads `GET /me/mcp-connection` to get `{enabled, url, providers}`.
The list contains only providers allowed by the learner's organization, in the order
`claude`, `chatgpt`. Both use the same URL. When the installation or organization disables
MCP, or neither provider is allowed, the result is `{enabled: false, url: null, providers: []}`.
The list controls which setup guides to show. The API still checks access on every MCP request.
With MCP off at installation, discovery and the MCP endpoint are absent and the API requires
no connector configuration.

## Out of scope

- Directory listings.
- Write tools. Only reads are allowed; a write from an assistant's chat needs its own design
  for consent and audit first.
- Hiding the `address` and `phone` scopes from the realm's advertised metadata
  (`include.in.openid.provider.metadata=false`), so ChatGPT cannot ask for scopes the
  assistant clients lack. The realm file leaves both to Keycloak's built-in scopes, so the
  setting would go in through a full `clientScopes` list in that file or through the admin
  API. Either is realm-wide and also touches `lms-web`, so it needs its own change, checked on
  a real Keycloak. Until then a sign-in that asks for either scope is refused whole.
- Refresh token rotation for the assistant clients, which the MCP spec asks of public clients.
  Keycloak's switch (`revokeRefreshToken`) is realm-wide, so it would change the web client's
  sessions too and needs its own change. Offline sessions are capped by the realm meanwhile.
