# LTI 1.3 launch (5.4)

The LMS is an LTI 1.3 **platform**: a course can launch an outside tool (an AI coach, a
roleplay, any LTI 1.3 tool), and the tool sends scores back through Assignment and Grade
Services (AGS) 2.0. Nothing here is specific to one kind of tool.

The protocol checks are pure functions in `packages/standards/src/lti`. The tables and queries
are in `packages/db/src/lti`. The endpoints are in `apps/api/src/lti`, served beside the JSON API
at `/lti` (like SCIM), because LTI has its own wire formats.

## Setting it up

| Setting                           | What it does                                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| `LMS_PUBLIC_URL`                  | The issuer tools know the LMS by, and the base of every LTI URL: https, unless it is localhost |
| `LTI_KEY_ENCRYPTION_KEY`          | 32 bytes, base64: encrypts the platform's private keys                                         |
| `LTI_KEY_ENCRYPTION_KEY_PREVIOUS` | Opens keys sealed under the key before                                                         |
| `LTI_FRAME_ANCESTORS`             | Web app origins that may start and frame a launch; empty is `LMS_PUBLIC_URL`'s                 |
| `LTI_ALLOW_HTTP_TOOLS`            | `true` allows http tool addresses, for development only                                        |

Until the first two are set, `/lti/*`, the admin LTI routes and the launch of an LTI course
answer 503 `lti_unavailable`, and the API logs why at start.

An IT admin (`platform.manage`) registers a tool in Settings > Outside tools, or at
`POST /admin/lti/tools` with its login
initiation URL, redirect URIs (matched exactly), target link URI, a key set URL or a pasted
public key, custom parameters, and which of name, email and roles the tool may receive. The
answer carries what to enter at the tool: issuer, client id, deployment id, and the
authentication, token and key set URLs. Registering, changing and removing a tool, and rotating
the platform key, are recorded with the audit helper. A tool a course still launches cannot be
removed. A change of the tool's key drops the access tokens it was given.

`POST /admin/lti/tools/:id/test` calls a saved tool's login address and key set and says whether
they answer and whether a key there is usable. It says no more than that, for ten calls a minute:
a reason would tell what else is on the network. Only a learner's launch proves the rest.

**Which addresses the API calls.** The key set and the test go through one fetch
(`apps/api/src/lti/tool-fetch.ts`). It never follows a redirect, and it never calls this server
itself (unless `LTI_ALLOW_HTTP_TOOLS` is on), a link-local address or a cloud's metadata address;
the check is on the address of the connection, so a name cannot change its answer in between.
Private networks (10.x, 172.16.x, 192.168.x) are allowed, because a tool may well run inside the
company. An admin who may add tools can therefore learn whether an https address there answers.

A course author (`courses.manage`) picks a tool from `GET /lti-tools` and sets the course's
content to `{ "kind": "lti", "toolId": "…", "url": "…" }`; the URL is optional and is
filled in with the tool's target link when the course is saved. Such a course is completed by the
tool (`tool_reports`).

## Launch

```
 Learner's browser             LMS API                                Tool
 POST /me/courses/:id/launch ─▶ course launch rules (enrolled, active,
                                published), attempt started or resumed,
                                lti_launches row with the start key's hash
          ◀─ { lti: { startUrl, launchId, startKey } }   (no-store)
 POST /lti/start (form:
   launch=launchId,
   key=startKey) ────────────▶ start key spent once, browser cookie set
          ◀─ 303 to the tool's login URL: iss, login_hint, target_link_uri,
             lti_message_hint (the launch id), client_id, lti_deployment_id
 ───────────────────────────────────────────────────────────────────▶ login
 GET|POST /lti/auth ◀───────────────────────────────────────────────── auth request
                                client id, then exact redirect URI, then
                                scope, response type and mode, prompt,
                                login_hint, nonce, state; the cookie names
                                the browser; launch spent once while the
                                person is active, enrolled, the course
                                published and still on this tool
          ◀─ page that posts id_token (RS256, 5 minutes) and state ─────▶ redirect URI
```

- **In a new tab.** The course page posts the form above to a new tab, never to a frame: browsers
  that block third-party cookies keep a framed tool from its session. The web app's pages tell
  other sites nothing about where a visitor comes from, and a browser then posts `Origin: null`.
  So while that page has the tool open, its referrer policy is `strict-origin`: `/lti/start` sees
  the web app's origin, never the page.
- **One use, short life.** A launch lives 5 minutes. Its start key and the tool's sign-in are
  each spent by one `UPDATE … WHERE … IS NULL`, so a replay or a second tab finds nothing.
- **Address.** The target link sent at the start is kept with the launch and is the one the
  id_token names, even if the course gets another in between. The id_token goes only to a
  redirect URI the tool still has when the launch is spent.
- **Nonce.** The tool's nonce is echoed once, in the id_token; the tool checks it. The id_token
  has its own `jti`. The LMS keeps no nonce list: a launch cannot be spent twice.
- **Tied to the browser.** `/lti/start` sets an `HttpOnly; Secure; SameSite=None; Partitioned`
  cookie of its own for each launch, so two tabs do not undo each other; `/lti/auth` needs it, so
  a sign-in request carried to another browser launches nothing. `/lti/start` takes POST only, so
  a link or prefetch cannot start a launch, and only from the LMS's own address or an origin in
  `LTI_FRAME_ANCESTORS`, so another site cannot sign its visitor in as somebody else.
- **The page.** The auto-post page allows only its own script, by hash, sets
  `frame-ancestors` from `LTI_FRAME_ANCESTORS`, and is sent `no-store` and `no-referrer`.

## What the tool learns about the person

By default only `sub`: a random id per tool and person (`lti_subjects`), so two tools cannot
match their learners, and the LMS's own ids never leave. Name, email and the Learner role are
sent only when the admin allowed each for that tool **and** `CONTEXT_INSTALL_MODE` is
`connected`. That is the context policy's switch (`docs/architecture/context-packet.md`): an
`internal-only` install sends nothing about people out, whatever a tool's settings say.
Custom parameters are the admin's, and the course id is both the context and resource link id.

## Keys

The platform's RSA key is made at first use and kept in `lti_platform_keys`, its private half
sealed with AES-256-GCM under `LTI_KEY_ENCRYPTION_KEY` (the `kid` is bound in, so a sealed key
copied to another row does not open). There is no cloud KMS: the install's secret store holds
the one setting. `/lti/jwks` serves every published key with its `kid`.

`POST /admin/lti/keys/rotate` publishes a new key at once and makes it sign **10 minutes**
later, longer than the 5 minutes tools are told to cache the key set. The old key signs until
then and stays published a day more. So a launch in flight during a rotation is signed by a key
every tool can already fetch, and an id_token signed just before stays checkable. One key at a
time has no end (a unique index), and rotations take turns under an advisory lock.

## Grade services

- **Token.** `POST /lti/token`: client credentials with a JWT assertion signed by the tool's
  key (RFC 7523). `iss` = `sub` = client id, `aud` = the token URL, at most 5 minutes long.
  Each assertion's `jti` is recorded in the same transaction that issues the token, so a
  replay is refused (`invalid_client`), and so is a tool whose key was changed or which was removed
  after the assertion was checked. The opaque token lives an hour and only its hash is kept.
  Granted scopes: `lineitem.readonly` and `score`.
- **Clock skew.** 60 seconds either way, for assertions. A spent `jti` is kept past its expiry
  by more than that, so the leeway cannot reopen it.
- **Rate limit.** 30 token requests a minute per tool, counted only after the assertion is
  verified, so nobody else can spend a tool's allowance. Counted per API process.
- **Line items.** One per course and tool, made at the first launch: `GET /lti/line-items/:id`,
  and `GET /lti/contexts/:courseId/line-items`, the course's own container named in the id_token. Every query is held to the token's tool and organisation, and to
  courses that still launch that tool.
- **Scores.** `POST /lti/line-items/:id/scores` (`application/vnd.ims.lis.v1.score+json`).
  The newest score by its timestamp is kept, compared at microsecond precision; an older one is
  answered 204 and ignored, as AGS says. One dated more than 5 minutes ahead is refused (400): it
  would shut out every later score. `activityProgress: Completed` completes the attempt, and
  the enrolment with the first completion, as for SCORM outcomes; a score is stored as given and
  maximum. Progress only goes up: a later score cannot undo a completion, and a score for an
  already complete attempt updates the result only.
- **Who may be scored.** A removed enrolment or a deactivated person stops new launches
  (`/lti/auth` rechecks) and later scores (403): the tool's word is not taken for someone who
  left. A `userId` the tool was never given is 400.

## Out of scope

Names and Role Provisioning Services, Deep Linking, line item create, change and delete
(`lineitem` scope), and the results service. Tools are registered by hand; dynamic registration
is not offered.

## Tests

No test makes a network call. A tool written in the suite (`apps/api/src/__tests__/lti-tool.ts`)
plays the tool's side of the IMS flow: it starts the login, sends the authentication request,
checks the id_token against `/lti/jwks`, signs its client assertion, gets a token and posts
scores. Key sets are served to the API through an injected `fetch`. The 1EdTech certification
suite needs network access and was not run.
