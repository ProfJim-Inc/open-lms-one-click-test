# Sign-in accounts for invited people

## The problem

An invite gives a person their place in the LMS and mails them a link, but no sign-in account.
On the bundled sign-in server (Keycloak) someone with server access then has to run
`scripts/first-admin.sh person@example.org` for them. With this feature, sending an invite also
makes the account, and the person chooses their first password through their invite link.

## The flow

```mermaid
sequenceDiagram
  actor Admin
  actor Person
  participant API
  participant SignIn as Sign-in server
  Admin->>API: POST /invites
  API->>SignIn: find the account by exact email, create it if absent (no password)
  API->>SignIn: for an admin, IT admin or auditor: give the account the role that asks for a code
  API-->>Person: mail with the invite link
  Person->>API: GET /invites/open/:token
  API->>SignIn: does the account have a password? Make it now if the invite could not
  API-->>Person: account: needs_password
  Person->>API: POST /invites/open/:token/password
  API->>SignIn: the role again if it is missing, then set the first password
  API-->>Person: account: ready
  Person->>SignIn: sign in with email and password
  Person->>API: first signed-in request accepts the invite
```

1. An admin invites someone under **People**. The API saves the person and the link as before,
   asks the sign-in server for an account with that email, and sends the mail.
2. The person opens the link, and the page is told the account's state. If the invite could
   not make the account (sign-in server down or slow), opening a working link makes it.
3. For `needs_password` the page asks for a password and posts it. The API checks the link, then
   that the account has no password yet, and sets it.
4. The person signs in on the usual sign-in page. Their first sign-in accepts the invite, as
   before. The sign-in server asks for their name if it has none.
5. For someone invited as an admin, IT admin or auditor, the account gets `lms-admin` as it is made, so
   Keycloak asks them to set up a one-time code at first sign-in and the LMS gives them their role.
   With `REQUIRE_ADMIN_MFA=false`, none of the steps about `lms-admin` on this page happen.

## Scope

**In:** the account on invite and on every resend; the first password through the invite link;
the account's state on the open-invite answer; the "choose your password" step on the invite
page, which lives in the stacked branch `feat/invite-choose-password`.

**Out:** any change to the sign-in server's realm, pages or sign-in flow. An install that uses
its own organisation's sign-in sets none of the settings below and behaves exactly as before.

## Components

| Part                                    | Job                                                                              |
| --------------------------------------- | -------------------------------------------------------------------------------- |
| `apps/api/src/invites/accounts.ts`      | The seam: `SignInAccounts`, and `noAccounts` for an install with none            |
| `apps/api/src/sign-in-accounts/`        | The Keycloak implementation: settings, token, calls, users, the role             |
| `apps/api/src/invites/account-step.ts`  | Calls `accounts.ensureFor` for each invite, in its own time, before the mails    |
| `apps/api/src/invites/held.ts`          | The invite a link leads to, shared by both link routes                           |
| `apps/api/src/invites/account-state.ts` | The account's state for the page, finishing an account the invite could not make |
| `apps/api/src/invites/password.ts`      | Choosing the first password                                                      |
| `apps/api/src/invites/attempts.ts`      | The cap on tries per invite                                                      |
| `packages/contracts/src/invites.ts`     | The shapes and refusal codes below, shared with the web app                      |

`SignInAccounts` is the one seam. `ensureFor(person)` is unchanged, and the person now carries
`secondStep`: whether a role of theirs is on the list sign-in itself uses for roles that need a
code (`admin`, `it_admin`, `auditor`). An implementation that can set a first password also offers
`firstPassword` (`stateOf` and `choose`); `noAccounts` offers neither, which is how the routes
know the feature is off. One that can have a code asked for later offers `codeLater`, which
`apps/api/src/people/sign-in-code.ts` calls after a role is given. The Keycloak implementation talks to the Admin REST API through one
injected HTTP function, so tests replace the network with a fake.

## API contract

Who may invite is unchanged: `POST /invites` and `POST /people/:id/invite/resend` need
`people.manage`, and only those two allow an account. The link of such an invite can finish the
account when the invite itself could not; nothing else makes one.

| Route                                | Who            | Answer                                                          |
| ------------------------------------ | -------------- | --------------------------------------------------------------- |
| `GET /invites/open/:token`           | holds the link | `200` with `organisationName`, `email`, `landing` and `account` |
| `POST /invites/open/:token/password` | holds the link | `200 { "account": "ready" }` for the body `{ "password" }`      |

The answers of `POST /invites` and `POST /people/:id/invite/resend` carry `makesAccounts: true`
on an install that makes the accounts and takes a first password, and leave it out otherwise. It
is a fact about the install, never about a person, so the screen need not tell the admin to make
accounts by hand.

`account` is `needs_password`, `ready` or `none`. `none` means nothing can be chosen here: the
install makes no accounts, or the sign-in server did not answer or could not make the account.

| Status | Code                | When                                                                                         | Routes |
| ------ | ------------------- | -------------------------------------------------------------------------------------------- | ------ |
| 404    | `not_found`         | The link ran out, was cancelled or never existed. No `details`                               | both   |
| 404    | `not_found`         | The person already came in through it: `details` `[{ path: "invite", message: "accepted" }]` | both   |
| 400    | `validation_failed` | A token over 200 characters (`params.token`)                                                 | both   |
| 400    | `validation_failed` | `body.password` is not 8 to 128 characters, or the sign-in server's rules refuse it          | POST   |
| 409    | `conflict`          | The account has a password: `details` `[{ path: "account", message: "ready" }]`              | POST   |
| 409    | `conflict`          | No account to set one on: `details` `[{ path: "account", message: "none" }]`                 | POST   |
| 429    | `too_many_requests` | More than 5 tries with one invite in 15 minutes, or two at the same moment                   | POST   |
| 503    | `auth_unavailable`  | The role could not be given, so no password was set. Or no answer came in time: see below    | POST   |

The POST also answers `bad_json` (400) and `payload_too_large` (413), as every route with a body.

## Settings

All on the API, read once at start. The feature is on only when the first four are known.

| Variable                         | What it is                                                  | Default                                                     |
| -------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| `SIGN_IN_ACCOUNTS_URL`           | The sign-in server's base address. The internal one is fine | None                                                        |
| `SIGN_IN_ACCOUNTS_CLIENT_ID`     | The service client the API signs in as                      | None                                                        |
| `SIGN_IN_ACCOUNTS_CLIENT_SECRET` | That client's secret                                        | None                                                        |
| `SIGN_IN_ACCOUNTS_REALM`         | The realm the accounts are in                               | The realm in `OIDC_ISSUER`, `OIDC_JWKS_URL` or `OIDC_REALM` |
| `SIGN_IN_ACCOUNTS_ADMIN_ROLE`    | The realm role that asks for a one-time code                | `lms-admin`                                                 |

None set: off, with no log line. Some set: off, and one warning at start names the missing ones.
All known: on, and the start logs `invite accounts are on`. An address that is not an http(s)
address stops the start, naming the setting and not its value. Compose passes them to the API.

## Security

- **What the link proves.** The token is 32 random bytes, mailed to the invited address, stored
  only as its SHA-256. Holding it is the same proof the open-invite route already accepts.
- **Who can cause an account.** An admin's invite is what authorises it. Opening the link only
  finishes it, for the invited address and with the roles the invite gave, through the same
  `ensureFor` (role included). It happens only for a link that works, after the account was read
  as absent, once at a time per invite however many open it, and within 5 seconds that reading
  and making it share. Two API instances asked at once make one account: the sign-in server
  refuses the second, which is read as "exists". A link that ran out, was cancelled, replaced or
  accepted never reaches the sign-in server, and an install with the feature off makes no call.
- **A password is never replaced.** The route sets one only on an account with no credential of
  any kind, no directory link and no outside sign-in linked to it. After the first password the
  answer is `conflict`, so a leaked or replayed link cannot reset it. The link also dies at the
  first sign-in, on cancel, on a resend, when the address changes, and after seven days.
- **The role comes before the password.** The sign-in server asks only an account holding
  `lms-admin` for a code, and the API gives an admin role only to a sign-in that proved one. So
  the role is given at the invite, to an account nobody can sign in to yet, and checked again
  before the first password: if it cannot be given, no password is set (`503`). An admin account
  therefore never exists with a password and without the role. Giving it twice changes nothing.
- **An invite never changes an account that can be signed in to,** not even for the role.
- **A role given later adds one thing.** `PUT /people/{id}/roles/{role}` with a role that needs a code
  gives the account `lms-admin`, and never makes an account or removes the role. An account with
  an outside sign-in linked to it is left alone: whoever controls that sign-in could set up the
  device, so a person [checks it first](../sign-in-saml.md#two-step-sign-in-after-saml). The answer's
  `signInCode` says how it stands: `asked`, `check_device`, `no_account` or `unconfirmed`. A role held
  over one team is never one of these, and makes no call.
- **With mail off** whoever invited holds the link and could set the first password: the same
  trust as handing over a temporary password by hand.
- **Never matched to someone else.** The lookup asks for an exact email and then compares the
  address itself. Two accounts with one address is treated as a fault, not a match.
- **At the same moment.** Only one password is taken at a time per invite in one API process. Two
  API instances could both read "no password" and both set one: the later stays, and both are
  told it worked. Both need the same working link. The sign-in server has no "set only if there
  is none", so this is left as it is.
- **Attempt cap.** Five tries per invite in fifteen minutes and one at a time, counted after
  the link is known to work and the body is valid. A wrong link never reaches the sign-in
  server. The count is kept in the API process, so several instances each count their own.
- **Least privilege.** Whoever has the client's secret can take over any account in the realm,
  admins included: `manage-users` covers everyone in it. Keep the secret only on the API and
  replace it if it may have leaked. The client holds only that role of its realm. Per the
  Keycloak 26.8 source that covers every call below, including giving an ordinary realm role.
  It cannot give out management roles, or change clients, realm settings or other realms.
- **Made at start-up.** With the client's ID and secret set on it, our Keycloak makes the client
  with exactly these rights and keeps its secret as set
  ([script](../../deploy/keycloak/create-invite-client.sh)). It marks the client it makes, with the
  attribute `lms.invite-client`. One without the mark is only used if it already has the secret
  that is set, which is how it knows a client made by hand. So a wrong ID never gives another
  system's client a new secret or any rights. A workflow checks all of this on a real Keycloak.
- **The client also needs the `kc-admin-api` client scope,** added as a default scope. From
  Keycloak 26.8.2 the admin API refuses a token without it with `401`, and a new client does
  not get it. This was found by running against a real Keycloak, not read from source. The
  scope gives no rights by itself. A `401` ends the cached token, so the next call signs in
  again: adding the scope needs no restart.
- **Never logged.** The secret, tokens, passwords, addresses and links. Lines carry ids only:
  `invite account created`, `invite account exists`, `invite account failed`,
  `invite account made on open`,
  `invite account request failed` (with the step and status), `invite account check failed`,
  `invite account role given`, `invite account role skipped`, `invite account role failed`,
  `invite password set` and `invite password refused` (with the reason), and for a role given
  later `sign-in code turned on`, `sign-in code request failed` (with the step and status) and
  `sign-in code left to do by hand` (with the state).
- **The floor of 8 characters** is the API's own. The sign-in server's password policy applies
  on top; the bundled realm sets none.

Calls made, all under `/admin/realms/{realm}`: `GET /users?email=&exact=true`, `POST /users`,
`GET /users/{id}/credentials`, `GET /users/{id}/federated-identity`,
`PUT /users/{id}/reset-password`, and for the role `GET /users/{id}/role-mappings/realm`,
`GET /users/{id}/role-mappings/realm/available` and `POST /users/{id}/role-mappings/realm`.

## When something fails

- **Sign-in server down or slow while inviting.** The invite is saved and mailed.
  `invite account failed` is logged with why (`ERROR`, `DEADLINE` or `SKIPPED`). The account is
  made when the person opens the link, or when the invite is sent again, whichever is first.
- **The account step has its own time.** At most 5 seconds for one account and 7 seconds for
  all the accounts of one request, five at a time, before any mail. None of it comes out of the
  mails' time (10 seconds for one, 20 for a request), and it never counts as a mail failure or
  stops the mails after it. Accounts and mails together stay under the web app's 30 seconds.
- **The role cannot be given at the invite.** The account stays and the invite goes out;
  `invite account role failed` is logged. The link takes no password until the role can be given.
- **Down when a role is given later.** The LMS role is given all the same. After five seconds the
  answer is `unconfirmed`, and the page names the account and what to check in Keycloak. The role
  may have been assigned all the same, and assigning it twice changes nothing.
- **Down when the link is opened.** The page still opens, with `account: none`, and
  `invite account check failed` or `invite account failed` is logged. Opening it again later
  makes the account. Every open reads the account's state, as before; only an absent account
  costs more, and that once at a time per invite.
- **Down when the password is posted.** `503`. Each call to the sign-in server gives up after five
  seconds. If the last one, which sets the password, ran out of time or its answer was lost, the
  password may be set all the same, so nobody may take a `503` to mean that there is none. The
  page says it may not be saved. Trying again is safe: it sets the password, or answers
  `conflict` with `ready`, and the page then offers sign-in. If the role could not be given, no
  password was set.

## Tests

- **Unit.** The Keycloak client against a fake HTTP function: token reuse and renewal, exact
  match, create, a clash read as exists, one retry after 401, faults, the role given before
  the password or no password at all, and no secret in any log.
- **Integration.** The invite routes with a recording `SignInAccounts` (who causes an account
  call, and which roles ask for the second step), and the password route through the real
  router against an in-process sign-in server that keeps accounts, passwords and roles.
- **End to end.** One journey through the whole app: invite, account made, `needs_password`,
  password set, `ready`, first sign-in accepts the invite; and the same for an invited admin.
  Through the real router and the in-process sign-in server: invited while it is down, it
  returns, the link makes the account, a password is chosen, sign-in accepts the invite; the
  same for an admin; opens at the same moment make one account; dead links and an install
  with the feature off make no call.

A script test keeps the settings and the service client's steps in Compose and the deploy guide
in step with the code. The automated tests run against an in-process stand-in, not a real
Keycloak: the Docker-based real-install journey does not cover this yet. A by-hand run against a
real Keycloak is what found the `kc-admin-api` requirement.

## Open questions for whoever owns sign-in

1. Ship the service client in the bundled realm? That is a realm change and is not made here.
2. Keep the API's floor of 8 characters, or leave length to the realm's policy alone?
3. Remove an account nobody used when its invite is cancelled or the address changes?
4. An emailed one-time code as a later way in, where the sign-in server can send mail?
