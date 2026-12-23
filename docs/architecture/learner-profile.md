# Learner profile (7.1)

One read-only view of a learner: their job role, teams, and where they stand on each skill.
Coaches, roleplays, tests and the tutor all read the same `LearnerProfile`
(`packages/contracts/src/learner/profile.ts`), so none of them works out gaps on its own.

The API builds the profile when it is read. Nothing is stored that the tables below don't
already hold, and 7.1 adds no tables.

## Request flow

Both routes are declared with #24's `api.route`, which fixes the order of the checks.

```
 GET /me/profile                 GET /admin/learners/:userId/profile
 access: 'signed-in'             access: 'progress.read'
        │                                      │
        └──────────────┬───────────────────────┘
                       ▼
          api.route: sign-in (token → principal)       no token → 401
                       │                                stranger, deactivated → 403
                       ▼  admin route only
          principal has progress.read?                   no → 403
          params: { userId: uuid } (zod)                 no → 400
                       │
                       ▼
          profile.service: getLearnerProfile(db, principal.organisationId, userId)
                       │                                 not found → 404
                       ▼
          profile.queries (every query scoped by organisation_id)
                       │
                       ▼
          profile-builder (pure) → response: LearnerProfile → 200
```

Code: `apps/api/src/routes/profile.ts` (the two routes) and `apps/api/src/modules/profile/`
(builder, queries, service).

## Tables read

| Table                  | Used for                                                                       |
| ---------------------- | ------------------------------------------------------------------------------ |
| `users`                | The learner exists in the organisation and is not deactivated                  |
| `learner_profiles`     | The learner's job role, if any                                                 |
| `job_roles`            | Job role name                                                                  |
| `org_unit_members`     | Memberships                                                                    |
| `org_units`            | Team names; only units of kind `team` are listed, never divisions              |
| `learner_skill_levels` | The learner's level per skill                                                  |
| `role_skill_targets`   | The level the learner's job role should reach per skill                        |
| `skills`               | Skill names                                                                    |
| `role_assignments`     | Read by #24's sign-in: the caller's org-wide roles, which give `progress.read` |

## How a profile is derived

- Levels and the job role's targets are merged by skill. A skill can have a level only (the
  role doesn't target it), a target only (unassessed), or both.
- `gap` is `target − level`, and only when both are known. A negative gap means the learner is
  above target.
- `weaknesses` are the skills with a gap above 0, worst gap first, then by name.
- An unassessed skill has no gap, so it is never a weakness.
- With no `learner_profiles` row the learner has no job role and so no targets. Their levels
  still show.
- `skills` are sorted by name. `updatedAt` is the latest change to the user, profile, levels
  or targets.

### Example

An Account Executive in two teams (and one division, which is not listed). Negotiation is 2
against a target of 4, Discovery 4 against 3, Objection handling is targeted at 3 but never
assessed, and Forecasting has a level her role doesn't target. `GET /me/profile` answers:

```json
{
  "userId": "8333b5e2-1963-42c4-b5cd-4e7daa126278",
  "jobRole": { "id": "d8d1ee5b-a675-41dc-b5dc-c768e745748d", "name": "Account Executive" },
  "teams": [
    { "id": "74f8457a-c44d-44d2-98bb-1c4992c3742a", "name": "EMEA Sales" },
    { "id": "0b30b8ec-8b20-4da0-adfc-9fb86c37619b", "name": "Enterprise Pod" }
  ],
  "skills": [
    {
      "skillId": "40da1fad-6a41-4b34-b420-ad04a7b35008",
      "name": "Discovery",
      "level": 4,
      "target": 3,
      "gap": -1
    },
    { "skillId": "bab10bea-b66e-40d9-aa78-16a46718e1ff", "name": "Forecasting", "level": 3 },
    {
      "skillId": "bc6e63ea-934f-4947-8904-12190aa9edc1",
      "name": "Negotiation",
      "level": 2,
      "target": 4,
      "gap": 2
    },
    { "skillId": "57b6ad00-1025-429d-88bc-fc1702d5249e", "name": "Objection handling", "target": 3 }
  ],
  "weaknesses": ["bc6e63ea-934f-4947-8904-12190aa9edc1"],
  "updatedAt": "2026-12-21T16:48:31.392Z"
}
```

## Routes

| Route                                 | Access          | Status codes                                                 |
| ------------------------------------- | --------------- | ------------------------------------------------------------ |
| `GET /me/profile`                     | `signed-in`     | 200 · 401 no token · 403 not registered or deactivated · 404 |
| `GET /admin/learners/:userId/profile` | `progress.read` | 200 · 401 · 403 (sign-in, or no `progress.read`) · 400 · 404 |
| Either, when the database fails       |                 | 500 `internal`                                               |

- `progress.read` comes from an org-wide `it_admin`, `admin`, `manager` or `auditor` role
  (`ROLE_PERMISSIONS` in `packages/contracts/src/access.ts`). A role over one unit gives
  nothing.
- `api.route` checks access before input, so a caller without access gets 403 whatever id they
  send. A bad id is 400 `validation_failed`, with `params.userId` in `details`.
- The admin route looks only in the caller's own organisation. A learner of another
  organisation, a deactivated learner and an unknown id all answer the same 404, so ids can't
  be probed across organisations.
- Errors are #24's `{ "error": { "code", "message", "details?", "requestId" } }`.
- Logs: see [What gets logged](#what-gets-logged).

## What gets logged

Every request gets #24's request line: method, route pattern (never the learner id), status,
duration, `reqId` and the caller's `userId`. A failure adds one `request failed` line whose
reason holds no query values. A successful read adds one info line, written through the `log`
that `api.route` hands each handler, so it carries the same `reqId` and `userId`.

| Event           | Message                   | Fields                                                                                              |
| --------------- | ------------------------- | --------------------------------------------------------------------------------------------------- |
| Profile read    | `learner profile read`    | `learnerId`, `self` (the caller read their own)                                                     |
| Profile refused | `learner profile refused` | `learnerId`, `reason` (`not_found`)                                                                 |
| Access refused  | `access refused`          | `route` (the pattern), `permission`, `params: { userId }` (the probed learner, only when it parses) |

A 404 for an unknown, deactivated or other organisation's learner logs `learner profile refused`,
so a probe shows which id was asked for. A caller without `progress.read` gets the shared
pipeline's `access refused` line (see [context-packet.md](context-packet.md#what-gets-logged)).
Any other 4xx or 5xx writes no domain line. No line holds a name, email, job role, team or skill.

## Sign-in

Sign-in is #24's: the bearer token is checked against Keycloak's keys and turned into a
principal from `users` and `role_assignments`. The profile routes read only `principal.id`,
`principal.organisationId` and, through `api.route`, its permissions. Without sign-in
settings, routes behind it answer 503 `auth_unavailable`.

## Out of scope

- Writing a profile: setting the job role, levels or targets.
- Team or unit managers seeing their own team: only org-wide roles give `progress.read`.
- Consent and context policies (the context packet, see `context-packet.md`).
- The admin and learner screens.
- Paging, caching or ETags on `updatedAt`.
