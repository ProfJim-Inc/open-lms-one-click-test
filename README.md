# open-lms (working name)

Open LMS is a self-hosted learning management system for courses, enrolments and learner progress.

> Licensed under [AGPL-3.0](LICENSE). SDKs will be Apache-2.0, and a commercial licence is
> available on request. The public name is still a placeholder. The repo stays private until
> customer names, paid assets and keys have been removed.

## Installation options

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/ProfJim-Inc/open-lms-one-click-test)

The button sets up a trial on Render. Read [the Render steps](docs/deploy.md#render) first.

- [Docker Compose](#run-it-on-one-server-development-setup) runs the full stack locally for development.
- [Helm](deploy/helm/README.md) installs the API and web app on Kubernetes. Provide PostgreSQL,
  Valkey or Redis, an S3-compatible bucket and a Keycloak realm separately.
- One-click installs are for trials only. [Render](docs/deploy.md#render) uses
  [render.yaml](render.yaml), [Railway](docs/deploy.md#railway) uses a dashboard template,
  [CapRover](docs/deploy.md#caprover) uses a one-click app, and
  [Coolify and Dokploy](docs/deploy.md#coolify-and-dokploy) take one file with ready images. Each
  needs only the first admin's email. No template has been tested live yet.

## Run it on one server (development setup)

**Existing install?** Keep your `.env` and [upgrade first](docs/upgrade.md). For a source build,
run `scripts/upgrade.sh --keycloak-only` before `up`. Never add `KEYCLOAK_DB` by hand to bypass
the upgrade.

For a **new install**, run the commands from the repository root on the Docker host. You need
Docker with Compose v2 or later (`docker compose` with `--wait`), OpenSSL, curl and at least
15 GB of [free disk space](docs/deploy.md#free-disk-space).
The containers include Node.js and pnpm for the build.
Ports 3000 (web), 4000 (API), 5432 (PostgreSQL), 6379 (Valkey), 8080 (Keycloak) and
8333 (SeaweedFS) must be free.

Keep this development stack private. It uses HTTP and publishes ports 3000 and 4000 on all
interfaces. Keycloak stores accounts in PostgreSQL.
For a public address, add the settings in [HTTPS on one server](docs/deploy.md#https-on-one-server)
to `.env` after step 4. Then use your own addresses in place of the `localhost` ones.

1. Copy the example settings.

   ```bash
   cp .env.example .env
   ```

   Leave `KEYCLOAK_DB=postgres` in place. Make the next three edits in `.env`.

2. Set `POSTGRES_PASSWORD` to the output of `openssl rand -hex 24`.
   Compose inserts the password directly into a database URL, so use URL-safe characters.

3. Set `KEYCLOAK_ADMIN_PASSWORD` to a different value from a second run of `openssl rand -hex 24`.

4. Set `BOOTSTRAP_ADMIN_EMAIL` to the first LMS admin's email address.

5. Start the services in the background. The command waits for the health checks.

   ```bash
   docker compose -f deploy/compose/docker-compose.yml --env-file .env up -d --build --wait
   ```

6. [Check the installation](docs/deploy.md#check-the-installation). Expect
   `"ready":true` at [http://localhost:4000/ready](http://localhost:4000/ready) and
   **You are signed out** at [http://localhost:3000/](http://localhost:3000/).

7. Create the first admin's account. The command prints the address to open and a temporary
   password, which it shows only once.

   ```bash
   bash scripts/first-admin.sh
   ```

8. Sign in at the [admin area](http://localhost:3000/admin) and
   [finish the first sign-in](docs/deploy.md#first-sign-in). You need an authenticator app.
   Then open [organisation setup](docs/deploy.md#organisation-setup) to name your organisation
   and save your choices.

See [Backup and restore](docs/backup.md) and [Container images and licences](docs/third-party-services.md).

### Test a fresh install

The optional [smoke test](scripts/smoke.sh) uses a disposable project, `open-lms-smoke`,
on the same six ports. It ignores your `.env` and removes its own containers and volumes.
It needs Bash, OpenSSL, curl 7.84 or later, `jq` and Python 3.9 or later.

1. If the development stack is running, free the ports with
   `docker compose -f deploy/compose/docker-compose.yml --env-file .env stop`.
2. Run `bash scripts/smoke.sh` from the repository root.
3. If you stopped the development stack, run
   `docker compose -f deploy/compose/docker-compose.yml --env-file .env start`.

The [900-second budget](docs/deploy.md#install-time) includes image pulls, builds and web
sign-in through sign-out. The test skips uploads and sets `REQUIRE_ADMIN_MFA=false` on its
API. The [admin sign-in workflow](.github/workflows/admin-otp.yml) tests one-time codes separately.

## Layout

| Path                   | What it contains                                                            |
| ---------------------- | --------------------------------------------------------------------------- |
| `apps/web`             | Next.js learner and admin pages, including browser sign-in                  |
| `apps/api`             | Express API for courses, enrolments and progress                            |
| `packages/contracts`   | Shared request and response schemas (Zod)                                   |
| `packages/ui`          | Shared web components                                                       |
| `packages/maker-ui`    | Maker components, themes and icons                                          |
| `packages/db`          | PostgreSQL schema (Drizzle) and migrations                                  |
| `packages/connectors`  | Document connector interfaces and permission checks                         |
| `packages/standards`   | SCORM 1.2/2004, xAPI, cmi5 and LTI 1.3                                      |
| `packages/logger`      | JSON logs with redaction, request logging and opt-in OpenTelemetry tracing  |
| `packages/config`      | Shared TypeScript config                                                    |
| `deploy/compose`       | Development stack with PostgreSQL, Valkey, SeaweedFS, Keycloak, API and web |
| `deploy/docker`        | Container images                                                            |
| `deploy/offline`       | Plans for an air-gapped bundle                                              |
| `deploy/helm`          | Kubernetes chart for the API and web app                                    |
| [`e2e`](e2e/README.md) | Playwright tests for desktop and phone, with a mock API                     |
| `docs`                 | Architecture, deployment and operations guides                              |

## Develop

For `pnpm dev` or database commands on the host, replace `change-me` in the root `.env` file's
`DATABASE_URL` with the same `POSTGRES_PASSWORD`. Keep `localhost:5432` in that URL.
Compose builds its own URL using the service name `postgres`. The host apps need ports 3000
and 4000 free.

```bash
nvm use            # Node 26
npm i -g pnpm@10  # Node 26 has no corepack
pnpm install
pnpm dev           # web :3000, api :4000
```

| Command          | Does                                  |
| ---------------- | ------------------------------------- |
| `pnpm test`      | Unit tests in every package (Vitest)  |
| `pnpm lint`      | ESLint                                |
| `pnpm typecheck` | TypeScript                            |
| `pnpm build`     | Builds everything (Turborepo, cached) |
| `pnpm format`    | Prettier                              |

Run one package: `pnpm --filter @open-lms/api test`.

## API document

The API describes itself as an OpenAPI 3.1 document, built from the routes and their Zod shapes
when it is first asked for, so there is no generated file to keep up to date. Get it from a running
install at `GET /openapi.json` (any signed-in person), or with no server at all:

```bash
pnpm --filter "@open-lms/api..." build
pnpm --silent --filter @open-lms/api openapi > openapi.json
```

A new route needs nothing extra to appear in it: `api.route({ ... })` is the whole step. No viewer
is shipped with the install; open the file in a viewer on your own machine. Details are in
`docs/api-document.md`.

## Audit log

What is recorded, what is not, and how to save it as a file are in `docs/audit-log.md`.

## Sample data

To fill an empty install with a believable organisation of 50 invented people (units, roles,
groups, courses, enrolments, skills and consent answers), run this against the database in `.env`:

```bash
ALLOW_SAMPLE_DATA=true pnpm --filter @open-lms/db db:seed
pnpm --filter @open-lms/db db:seed:remove
```

The second command takes it all out again and leaves every other organisation as it was. Loading
needs the setting on purpose, so it never happens by accident, and it creates no sign-in accounts.
How to run it in a compose install, which sample person to sign in as and what is in the data are
in `docs/sample-data.md`.

## CI

- `ci.yml`: format, lint, typecheck, test, build on every pull request.
- `security.yml`: gitleaks secret scan, dependency licence check, and a private-name check
  (customer names and internal hosts, from the `PRIVATE_NAMES` secret).
- `smoke.yml`: builds the four images (api, web, keycloak, seaweedfs) and runs the clean-install smoke
  test, on every change to apps, packages or deploy.
- `browser-tests.yml` runs every browser test once a day and on manual dispatch. Pull requests run
  the smoke tests only, in `e2e.yml`.
- `backup.yml` runs a disposable backup and restore test nightly and on manual dispatch.
