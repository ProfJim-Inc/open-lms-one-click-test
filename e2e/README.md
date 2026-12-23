# End-to-end tests

Playwright tests for the web app (`apps/web`): the learner area at `/`, the admin area at `/admin`
and the setup wizard at `/admin/setup`. Every spec runs in two projects, `desktop` (Desktop
Chrome) and `phone` (Pixel 7), because the learner app must work on a phone.

## Layout

- `playwright.config.ts`: projects, reporters, the local web server and the mock API.
- `fixtures/`: `test` and `expect`. The `page` fixture fails a test on any console error,
  uncaught exception, failed request or HTTP 4xx/5xx response. `signInAs` signs the browser in.
- `helpers/`: `expectNoA11yViolations` (axe, WCAG 2.2 AA tags), `expectNoHorizontalOverflow`,
  `expectTouchTarget` (44px) and `meCalls` (how often the web app asked the mock API).
- `mock-api/`: a stand-in for the LMS API and the people it knows (see "Signing in").
- `pages/`: page objects with role and name locators, and the route table they read.
- `scripts/`: `check-smoke-cap.mjs` and its unit tests in `__tests__/` (`pnpm --filter @open-lms/e2e test`).
- `specs/smoke/`: `@smoke` tests. `routes.spec.ts` checks every route in `pages/routes.ts`.
- `real-install/`: courses on a real install (see below).
- `specs/journeys/<feature>/`: full user journeys, one folder per feature. `admin-shell/` covers
  the admin menu by keyboard, the settings tabs, Home, the phone navigation and every "cannot show the
  admin area" page.

## Smoke vs journeys

- **Smoke** (`specs/smoke/`, tagged `@smoke`): fast checks that the app is up and every route
  renders. They are the only browser tests that run on every PR and on main.
- **Journeys** (`specs/journeys/<feature>/`, untagged): longer flows such as enrolling or
  finishing a course. Run them locally before a PR that touches the feature: a PR's checks leave
  them out. `browser-tests.yml` runs them all on main once a day, and by hand from the Actions tab.

A new test is a journey unless it guards something every PR could break. Tag a smoke test with
`test(title, { tag: '@smoke' }, ...)`.

The smoke suite is capped at 20 tests per project (`SMOKE_CAP_PER_PROJECT` in
`scripts/smoke-cap.mjs`) so PR time stays flat as the app grows. CI runs
`pnpm --filter @open-lms/e2e check:smoke-cap` before installing browsers and fails above the cap.
Over the cap, move a test to a journey rather than raising the limit.

## Run locally

```bash
pnpm install
pnpm --filter @open-lms/e2e exec playwright install chromium   # once
pnpm --filter @open-lms/e2e test:e2e         # everything: smoke and all journeys
pnpm --filter @open-lms/e2e test:e2e:smoke   # what CI runs
```

To run one feature's journeys: `pnpm --filter @open-lms/e2e test:e2e specs/journeys/<feature>`.

With `E2E_BASE_URL` unset, Playwright builds `@open-lms/web` and serves it with `next start` on
http://localhost:3000, with `API_BASE_URL` pointing at the mock API on port 4010. Servers already
running on those ports are reused outside CI, so a web server you started yourself must have been
given the same `API_BASE_URL`. Set `E2E_WEB_PORT` to serve the web app on another port, and
`MOCK_API_PORT` to serve the mock API on another port.

Useful flags: `--project=phone`, `--headed`, `--ui`. After a failure, open the report with
`pnpm --filter @open-lms/e2e exec playwright show-report`. Traces, screenshots and video are
kept for failed tests in `test-results/`.

## Run against a deployed URL

```bash
E2E_BASE_URL=https://lms.example.org pnpm --filter @open-lms/e2e test:e2e
```

No local server is started in that case, and tests that sign in are skipped: they need the mock
API.

## Courses on a real install

`real-install/` has no mock. The workflow `real-install.yml` builds and starts the Compose install,
then people sign in through Keycloak, make courses, take them and are given roles. SCORM and cmi5
lessons are also taken in Firefox and in WebKit, which is Safari's engine but not Safari, and so is
a course made of modules. Last, someone imported from a CSV file watches an uploaded video and
finishes a learning path, and WebKit plays an uploaded MP4. It runs on main after each merge, and by
hand from the Actions tab. Its pictures, each page on a desktop and on a phone, are kept with the
run for 7 days, with every server's log in `servers.log`. These tests run in order, file by file,
and need an empty install, so they are not part of `test:e2e`.

## Signing in

The admin area asks the API who is signed in from the web server, not from the browser, so a
test cannot intercept that call in the page. Instead the web server talks to `mock-api/server.ts`,
which answers `GET /me` by the access token it is sent. `mock-api/personas.ts` lists the tokens:
people (`it-admin`, `manager`, `learner`, `new-learner`, `busy-learner`, `package-learner`, `directory-learner`, `newer-api`) and failures (`expired`, `not-registered`,
`email-not-verified`, `deactivated`, `forbidden`, `auth-down`, `broken`, `unreachable`).

```ts
test('a manager sees the people page', async ({ page, signInAs }) => {
  await signInAs('manager');
  await page.goto('/admin/people');
});
```

`signInAs` sets the cookie the web app reads its access token from. Without it nobody is signed
in. To add a person or a failure, add a row to `personas.ts`.

## Learner courses

The mock also answers the learner's course routes (`/me/courses`, one course, launch, progress
and complete) the way the real API does, including its rule for how much play time one report
can add. Each signed-in test gets its own copy of its person's enrolments, listed in
`mock-api/courses.ts`, so tests never see each other's progress. The shapes there are typed from
`@open-lms/contracts`, so a mock that drifts from the API fails `pnpm typecheck`.

Course content comes from the mock too, never from the internet: silent WAV clips of a set
length (served with byte ranges, so seeking works), a page that is not a video, and plain pages
for link courses. The mock asks for a progress report every second instead of every 30.

`/me/name` is answered by the same rules as the real API: a saved name shows in `/me` too, and
`directory-learner` cannot change theirs.

Two addresses are for tests only, through `helpers/learning.ts`: `change()` makes something go
wrong for one test's learner (expire the session, fail the next launches or reports, save a
report but answer it with an error, unpublish a course, remove an enrolment) and `stored()` reads
what the mock has recorded. Every launch gets a new `launchId`; a report from an older launch is
refused with `launch_superseded`, as the real API does. A test that makes the
server fail on purpose takes its page from `pageExpecting` in `fixtures/learner.ts`, naming the
console errors and failed requests it expects; anything else still fails the test.

## Learner connectors

`mock-api/connections.ts` answers `/me/connectors` with every connector, of which Google Drive can be
connected. It stands in for the sign-in page of the provider: it sends the browser straight back, as if the person clicked "Allow".

## Add a route

Add a row to `APP_ROUTES` in `pages/routes.ts`. The smoke spec picks it up on both projects. Give
the row a `persona` when the page needs someone signed in.
