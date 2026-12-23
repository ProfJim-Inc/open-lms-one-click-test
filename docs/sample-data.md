# Sample data

One command fills an empty install with a believable organisation of 50 people, so every screen
has something to show. Another command takes it out again. Every name, address and course in it
is invented.

## Loading it

From a checkout, with `DATABASE_URL` in the environment or in the `.env` at the top of the
checkout:

```bash
ALLOW_SAMPLE_DATA=true pnpm --filter @open-lms/db db:seed
```

In PowerShell, set it for the session first: `$env:ALLOW_SAMPLE_DATA = 'true'`, and clear it
afterwards with `Remove-Item Env:ALLOW_SAMPLE_DATA`.

For Compose, [upgrade first](upgrade.md) if your `.env` lacks `KEYCLOAK_DB`. Then run a
one-off container of the API image.

```bash
docker compose -f deploy/compose/docker-compose.yml --env-file .env run --rm \
  -e ALLOW_SAMPLE_DATA=true api \
  node node_modules/@open-lms/db/dist/sample-data/main.js load
```

The tables must be there first. The API applies the migrations when it starts with
`MIGRATE_ON_START=true`, which the compose install sets, so start it once before loading.

Options go after the script name (`pnpm --filter @open-lms/db db:seed --people=5000`):

| Option               | Meaning                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| `--people=N`         | How many people to make, from 50 to 1,000,000. The default is 50.        |
| `--today=YYYY-MM-DD` | The day every date is counted back from. The default is the current day. |

Loading is safe to repeat: when the sample organisation is already there, the command says so and
changes nothing, whatever options it was given. To load it differently, remove it first.

### Why it needs a setting

`ALLOW_SAMPLE_DATA=true` has to be in the environment of the command itself. Without it, `load`
stops before it connects to anything. Give it for the one run, as above. A line in `.env` does not
count: the commands take `DATABASE_URL` from that file and nothing else. The point is that nobody
fills a real install by running a command from their shell history.

## Removing it

```bash
pnpm --filter @open-lms/db db:seed:remove
```

or, in a compose install, the same one-off command with `remove` in place of `load` (the setting
is not needed to remove).

Removing deletes the sample organisation, and every table that belongs to an organisation goes
with it. Rows of any other organisation are not touched.

If the sample organisation holds rows the sample data did not write, the command stops and lists
them by table, because removing would delete those too. That covers a person, a course or a group
someone added, and also what a sample person did after signing in, such as an enrolment or a
consent answer. Run it again with `--force` to go ahead.

The command tells its own rows by their ids. So it does not notice a change to a sample row (a
renamed course), or a row that only ties two sample things together: a sample person put in a
sample team or group, or a learner profile, a skill level or a current consent answer written for
a sample person. Those go with the organisation without a warning.

Loading writes no audit records: an audit record says that someone did something, in a request,
and nobody did what the sample shows. A change made later in the sample organisation, such as an
admin deactivating a sample person, does write one. The audit table refuses to delete a record
except with its whole organisation, so a record is one more row the sample did not write: the
command stops and lists `audit_events`, and `--force` removes the records with the organisation.
Records of every other organisation stay.

The sample has no SCIM token. A stored token is only the digest of a secret, so an invented one
would either be a credential nobody asked for or a row that can never be used. The rows SCIM owns
are there without one; nothing changes them until someone makes a token for the sample
organisation and points a directory at it. A token made for it is a row the sample did not write:
the command stops and lists `scim_tokens` (and the audit record of making it), and `--force`
removes it with the organisation. A record of a change the directory made through a token counts
the same as one an admin made.

## What is in it

The sample organisation always has the id `5eed5eed-0000-4000-8000-000000000000`, and every row
the sample data writes has an id that starts with `5eed5eed-`.

- **People (50):** most are active; some were invited and have never signed in; some were added by
  an HR import; three were put in by the company directory over SCIM, with a directory id and a
  SCIM user name, one of them not signed in yet and one with no name; some were deactivated, with
  and without ever signing in; two have no name yet.
- **Units (13):** divisions with teams under them, down to three levels, plus a leadership team at
  the top level. Team sizes run from 3 to 11, and "Night Shift" is empty. One person sits in two
  teams (Engineering and Platform). Three people sit in no unit.
- **Roles:** every role is held by someone (`it_admin`, `admin`, `author`, `manager`, `auditor`).
  Six people are managers of particular units only, one of them of two units. One person holds two roles, one
  holds the same role from two sources, and one who has left still has a role on record.
- **Groups (6):** five with between 4 and 14 members and one that is empty. One, "Site leads", is
  kept by the company directory over SCIM, with its members written as SCIM writes them.
  "New starters" holds everyone added in the last 60 days. Some people are in several groups, some
  in none, and someone who has left is still a member.
- **Courses (8) and enrolments:** link courses, each opening `https://example.com/` and completed
  by confirming. Published ones with enrolments not started and completed, one nobody is enrolled
  in, a draft, and a withdrawn course that kept its enrolments. One person is enrolled in
  everything; one in ten is enrolled in nothing.
- **A course made of modules:** "Sales onboarding", with three modules of two links each. It is
  published, and nobody is enrolled in it yet.
- **Skills:** skills, job roles with the level each expects, a learner profile for most people and
  skill levels from each source.
- **Consent:** the answers people gave for each outside source (HR, CRM, documents, tickets), with
  the history behind them. Some said yes, some no, and some changed their mind. There are no
  context policies yet, because the items a policy is for do not have a table yet.
- **Dates** are spread over the seven months before the day of loading, and they hang together:
  nobody is enrolled before they were added, or completes anything after they left.

With more than 50 people the first 50 stay exactly as above; the rest fill teams of 12 in new
"Region" divisions, and one more course is added for every 2,000 people.

The same options always give the same rows: the same ids, names and dates. Nothing is random and
the clock is read once, for the day, only when `--today` is not given.

## Signing in as a sample person

The sample data writes people to the database only. It does not create accounts on the sign-in
server and it holds no passwords.

Six sample people are kept for this, as they would be before a first sign-in. Give one of them an
account on your sign-in server with the same email address, marked as verified, and the first
sign-in with it is linked to that person. None of the six is an auditor: to try that role, give it to
one of them under **People**.

| Email                     | Signs in as                            |
| ------------------------- | -------------------------------------- |
| `ada.alder@example.test`  | IT admin                               |
| `bram.birch@example.test` | Admin                                  |
| `cleo.cedar@example.test` | Author                                 |
| `dara.dune@example.test`  | Manager of the whole organisation      |
| `eli.ember@example.test`  | Manager of the Customer Care team only |
| `fenn.flint@example.test` | A learner with no role                 |

The same works for any other sample person who was invited and has not signed in yet. The command
prints these six addresses after a load.

`example.test` is a domain kept for tests. It never resolves, so no mail to a sample person can
leave the install.

## The sample organisation and the first admin

`BOOTSTRAP_ADMIN_EMAIL` never puts the first admin in the sample organisation, and a sample IT
admin who has signed in does not count as "an IT admin has signed in". So loading the sample
before the real first sign-in does not lock the owner out. If the setting names a sample person,
the API logs an error at start and gives nobody a role: use another address.

The sample IT admin can still do everything an IT admin can do, across the install. That is
another reason to load the sample only on an install nobody relies on.

## Adding a table to the sample

Add one entry to `SECTIONS` in `packages/db/src/sample-data/sections.ts`, after the tables it
points at, with a generator that gives its rows ids from `sampleId`. Removing needs no change, as
long as the table has an `organisation_id` that is deleted with its organisation. If a table would
keep rows of the sample organisation, removing stops and puts everything back, and a test asks for
a row of another organisation in every such table, so each one is checked. A table with no
`organisation_id` of its own is not checked at all, and a table with no id in its primary key is
always reported as holding rows the sample did not write.
