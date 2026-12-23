# Context packet

A coach, roleplay or assessment works better when it knows who it is talking to: their job role,
their weakest skills, the deal they are working on. The **context packet** is the one message that
carries this to an item at launch. Task 7.3 stores what each item may know and what each learner
agreed to share. Task 7.2 builds the packet from that, and from nothing else.

## How a packet is built

```
 learner profile ─┐
 item policy ─────┤
 consents ────────┼──► buildContextPacket ──► { ok: true, packet }    (ContextPacket v1)
 connector records┤                       └─► { ok: false, reason: 'internal-only' }
 install mode ────┘
```

`buildContextPacket` (`apps/api/src/modules/context/`) is pure: no database, no network, and the
clock is passed in. The caller reads the inputs; the builder only decides what goes in. It checks
the result with `ContextPacket.parse` and throws if the result breaks the contract, because that
means the caller passed bad input, not that the learner should be refused.

### Assembling a packet from the database

`assembleContextPacket(db, input)` (`assemble-context-packet.ts`) is the one caller that reads
those inputs. Every read is scoped by the caller's `organisation_id`.

```
 CONTEXT_INSTALL_MODE ──► installModeOf ── internal-only ──► { ok: false, reason: 'internal-only' }
                              │ connected                    (nothing is read)
                              ▼
 users, learner_profiles, … ──► getLearnerProfile (7.1) ── none ──► { ok: false, reason: 'not-found' }
                              │
 context_policies ────────────┤ findPolicy           (no row → [])
 consents (granted = true) ───┤ findGrantedSources
 connector records (input) ───┤
                              ▼
                     buildContextPacket ──► { ok: true, packet }
```

- **Input:** `organisationId`, `userId`, `item`, `attemptId`, `resultUrl`, `now`, and optionally
  `locale`, `records` and `installMode`.
- **Not found:** an unknown learner, a deactivated one, or one of another organisation gives
  `{ ok: false, reason: 'not-found' }` instead of throwing.
- **Files:** `policy.queries.ts` and `consent.queries.ts` read the tables, `install-mode.ts`
  reads the setting, and `assemble-context-packet.ts` puts them together.
- The launch route (7.4) is its caller: see [context launch](context-launch.md#the-launch-route).

### Install mode

`CONTEXT_INSTALL_MODE` is `connected` or `internal-only`. `contextInstallMode(env)` reads it, and
the assembler treats an unset or unknown value (a typo, a different case) as `internal-only`. An
install therefore sends no learner context until an admin sets `connected` on purpose. On
`internal-only` the assembler returns before it reads anything about the learner.

## What each field needs

| Field      | Packet key         | Needs policy | Needs consent | Notes                                                 |
| ---------- | ------------------ | ------------ | ------------- | ----------------------------------------------------- |
| `role`     | `learner.role`     | yes          | none          | Job role name; left out if the learner has none       |
| `team`     | `learner.teams`    | yes          | none          | Team names only; left out if the learner has none     |
| `skills`   | `weakSkills`       | yes          | none          | Skills with a gap, worst first; `[]` when not allowed |
| `accounts` | `context.accounts` | yes          | `crm`         | Only when the connector returned at least one record  |
| `deals`    | `context.deals`    | yes          | `crm`         | As above                                              |
| `docs`     | `context.docs`     | yes          | `docs`        | As above                                              |
| `tickets`  | `context.tickets`  | yes          | `tickets`     | As above                                              |

Role, team and skills already live in the LMS, so the admin's policy is enough. Records come from
outside systems, so the learner must also have said yes to that source. Both rule lists are data
tables in `packet-rules.ts`.

## Where policy and consent are stored

| Table              | Key                          | Holds                                     | No row means                 |
| ------------------ | ---------------------------- | ----------------------------------------- | ---------------------------- |
| `context_policies` | `(organisation_id, item_id)` | `allowed_fields`: known fields, each once | the item gets nothing        |
| `consents`         | `(user_id, source)`          | the current `granted` for each source     | the learner has not said yes |
| `consent_events`   | `id`                         | every answer ever given, never changed    | no answer was ever recorded  |

- Deny is the default. An empty `allowed_fields` is the same as no row.
- `consents` is tied to the learner's organisation by the composite key to `users`, and goes with
  the person or the organisation. `context_policies` goes with the organisation.
- `item_id` has no foreign key yet. Coaches, roleplays and assessments get their table in module 5,
  and the key is added then.
- The database cannot import `@open-lms/contracts`, so its CHECK lists are copies. An API test
  keeps them equal to `ContextField` and `ContextSource`.

### Consent history

`consents` is the current answer; `consent_events` is the audit trail behind it.

- **One write path.** `recordConsent` in `@open-lms/db` takes `organisationId`, `userId`,
  `source`, `granted`, an optional `actorId` and `noticeVersion`. It checks the learner belongs to
  the organisation, appends the event and upserts the `consents` row in one transaction, and
  returns the event. Nothing else writes either table. If two answers race, the one recorded later
  stays current.
- **What an event holds.** The learner, the source, yes or no, `actor_id` (who recorded it; null
  when the learner did it themselves), `notice_version` (which consent notice text they saw) and
  `recorded_at`.
- **Append-only.** A trigger rejects any UPDATE. Migration `0008` adds it and is hand-written,
  because drizzle-kit cannot express triggers.
- **Outlives the person.** `user_id` and `actor_id` have no foreign key, so deleting a person
  removes their current `consents` rows but keeps the evidence of what they agreed to.
- **Deleted only with the organisation.** DELETE stays allowed because the organisation cascade
  needs it. Rows are never deleted any other way.

## The admin screen

The page of a coach or roleplay course has a "What it may read" row. It leads to
`/admin/courses/:id/may-read`, which sets that course's policy, one switch at a time.

- The row and the page need `context.manage`, the permission the policy routes ask for, as well as
  `courses.manage`, which opens the courses pages. IT admins and admins have both. A creator does
  not see the row, and is refused at the address.
- It offers `role`, `team` and `skills`, which a launch sends today. A field from a connected tool
  is shown only when a policy already allows it, so it can be turned off. Launches fetch no
  records yet; `SENT_FIELDS` in `courses/_mayread/fields.ts` is the list to extend when they do.
- A PUT replaces the whole list, so each switch reads the policy again and changes one field.
- It cannot tell whether the install is `internal-only`: no route says so.

## Policy and consent routes

All four are declared with `api.route` (`apps/api/src/routes/context-policy.ts` and
`consents.ts`). Errors are the usual `{ "error": { "code", "message", "details?", "requestId" } }`.

| Route                                     | Access           | Body                | Answer                                                                           |
| ----------------------------------------- | ---------------- | ------------------- | -------------------------------------------------------------------------------- |
| `GET /admin/items/:itemId/context-policy` | `context.manage` |                     | `ContextPolicyResponse`                                                          |
| `PUT /admin/items/:itemId/context-policy` | `context.manage` | `ContextPolicyBody` | `ContextPolicyResponse`                                                          |
| `GET /me/consents`                        | `signed-in`      |                     | `ConsentsResponse`: every consent source, once, with its current `noticeVersion` |
| `PUT /me/consents/:source`                | `signed-in`      | `ConsentBody`       | `ConsentStatus`: the answer just recorded                                        |

| Status | When                                                                                                                                     |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 200    | Read, or written                                                                                                                         |
| 400    | `itemId` not a guid, an unknown `source` or `hr`, an unknown or repeated field, a bad notice version, a body key the route does not name |
| 401    | No token                                                                                                                                 |
| 403    | Not registered or deactivated; for the policy routes, no `context.manage`                                                                |
| 409    | `notice_outdated`: a consent `noticeVersion` that is not the current one for its source                                                  |
| 500    | The database failed                                                                                                                      |

- **`context.manage`** is held by an org-wide `it_admin` or `admin`. Which learner data leaves
  the LMS is a privacy decision, so authors (`courses.manage`) and managers don't get it, and
  `org.manage` is not stretched to cover it.
- **Item ids:** any guid Postgres can hold, read in lower case (`ContextPolicyParams`), as the
  groups API does, so an id typed in upper case is the same item.
- **Policy:** a GET with no row answers `{ itemId, allowedFields: [] }` with no `updatedAt`. A
  PUT creates or replaces the row for the caller's organisation only, so an admin of another
  organisation sending the same item id gets their own row and never sees or changes this one.
- **Audit record:** a PUT that changes the allowed fields also writes `context_policy.updated`, in
  the same transaction (`saveContextPolicy` in `@open-lms/db`). It keeps who made the change, which
  item, and the allowed fields before and after. Saving the same fields again records nothing. Two
  saves at once queue, so "before" is always what the earlier one left.
- **Consent sources:** the routes accept and list only the sources a consent gates today, `crm`,
  `docs` and `tickets` (`CONSENT_SOURCES`, beside `CONSENT_NOTICES`). `hr` stays in
  `ContextSource` and the database, but role, team and skills go into a packet on the policy
  alone, so `PUT /me/consents/hr` is 400 like an unknown source and `GET` does not list it.
- **Consents:** both routes act on the caller only. A source never answered is listed as
  `granted: false` with no `updatedAt`. A PUT writes through `recordConsent` with no `actorId`
  (the learner answered), so every answer stays in `consent_events`.
- **Notice versions:** the server holds the current notice version for each source in
  `CONSENT_NOTICES` (`apps/api/src/modules/context/consent-notices.ts`), all `v1` today. Each item
  of `GET /me/consents` carries it as `noticeVersion`, so the web app shows that notice. A PUT
  whose `noticeVersion` is not the current one for its source is refused with 409
  `notice_outdated` and records nothing; otherwise the server's version is recorded, so the
  history proves which notice text was seen. Bump a version in the table when its notice text
  changes.

## What gets logged

Each event below writes one info line, with ids, counts and names of blocks only. Route
handlers write through the `log` that `api.route` hands them, so each line carries the request's
`reqId` and the caller's `userId`. The assembler takes an optional `log` in its input, silent
when left out; the launch route (7.4) passes its handler's.

| Event            | Message                  | Fields                                                                                     |
| ---------------- | ------------------------ | ------------------------------------------------------------------------------------------ |
| Policy saved     | `context policy saved`   | `itemId`, `fieldCount`                                                                     |
| Consent recorded | `consent recorded`       | `source`, `granted`                                                                        |
| Packet built     | `context packet built`   | `itemId`, `itemKind`, `weakSkillCount`, `blocks` (keys of `context`)                       |
| Packet refused   | `context packet refused` | `itemId`, `reason` (`internal-only` or `not-found`)                                        |
| Consent refused  | `consent refused`        | `source`, `reason` (`notice_outdated`)                                                     |
| Access refused   | `access refused`         | `route` (the path pattern), `permission`, `params` (the path params, only when they parse) |

- **Not logged beyond the request line:** reading a policy, `GET /me/consents`, `/health` and
  `/ready` (the probes have no request line either).
- **Never logged:** which fields a policy allows, the packet, names, emails, skills, record
  titles or URLs.
- **Access refused** is written by `api.route` itself, for any route, when the caller lacks the
  route's permission (403 `forbidden`). It carries the route's path params, nested under
  `params` so none can collide with `reqId` or the caller's `userId`, and only when they parse
  with that route's own `params` schema: a 403 on the policy routes logs
  `params: { itemId }`, while a raw value that is not a guid is left out. The query and body are
  never logged.
- Any other 4xx or 5xx writes no domain line; the error handler's `request failed` line and the
  request line cover it.

## Internal-only installs

An install set to `internal-only` sends no learner context to any item, whatever the policy and
consents say. The builder returns `{ ok: false, reason: 'internal-only' }`. Hosted coaches and
roleplays sit outside the network, so 7.4 does not launch them on such an install: it shows the
learner a short notice that the item isn't available, and sends nothing.

## What never goes in

- The learner's id, email or name.
- Job role and team ids (names only).
- Skills with no gap, and skills that were never assessed.
- Any record whose source the learner has not agreed to, even if the connector fetched it.

The packet itself never goes in a launch URL, as a query string or fragment. It is sent in the
request body or a signed POST, because URLs end up in server logs, proxies and browser history.

## Example

An Account Executive in team West is weak in Negotiation (level 2, target 4) and has never been
assessed in Forecasting. A coach's policy allows `role`, `skills` and `deals`. The learner has
granted `crm` but not `docs`. The connectors return one deal and one doc. The packet:

```json
{
  "version": 1,
  "item": { "id": "0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c02", "kind": "coach" },
  "attemptId": "9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c03",
  "resultUrl": "https://lms.example.test/api/results",
  "locale": "en-GB",
  "learner": { "role": "Account Executive" },
  "weakSkills": [
    {
      "skillId": "1d2e3f40-5a6b-4c7d-8e9f-0a1b2c3d4e10",
      "name": "Negotiation",
      "level": 2,
      "target": 4
    }
  ],
  "context": {
    "deals": [
      {
        "id": "deal-42",
        "title": "Riverside renewal, stuck on price",
        "url": "https://crm.example.test/deals/42"
      }
    ]
  },
  "issuedAt": "2026-12-21T10:00:00.000Z",
  "expiresAt": "2026-12-21T10:15:00.000Z"
}
```

No team (not allowed), no doc (no `docs` consent), no Forecasting (never assessed), no ids or
email. With an empty policy the same launch gets only the envelope: `learner: {}`,
`weakSkills: []` and no `context`. On an internal-only install it gets no packet at all.
`launch-walkthrough.test.ts` pins all three cases.

## How 7.4 will use it

The launch route (7.4) will:

1. Create the attempt and its `attemptId`, and record the launch in `context_launches`.
2. Read the item's policy and the learner's granted consents, and fetch records only for fields
   that are allowed and consented. Connectors copy titles on a schedule, before anyone is
   asked, and `readableRecords` does not look at consent: the caller must check the `crm` or `docs`
   consent first, and log each read.
3. Call `assembleContextPacket` with `contextInstallMode(process.env)`, sign the packet, and hand
   it to the item.

## Not in this work

- The consent screen.
- An admin recording consent on a learner's behalf (the `actorId` path).
- Editing the consent notice versions: they are a data table in code, not an admin setting.
- `hr` consent: it waits for the decision on whether role, team and skills need consent.
- The launch route, packet signing and the `context_launches` table (7.4).
- The items table and the `item_id` foreign key (module 5).
