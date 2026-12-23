# Contributing

0. Outside contributors sign the Contributor Licence Agreement before their first pull request
   is merged (text to be added), so the project can also be offered under a commercial licence.
1. Branch from `main`. Use conventional commits (`feat(api): ...`, `fix(web): ...`).
2. Every change ships with a test that fails without it.
   Keep unit and integration suites in the nearest module’s `__tests__/` directory. Script tests
   live in `scripts/__tests__/`. Browser specs stay in their existing `e2e/` trees.
3. `pnpm lint && pnpm typecheck && pnpm test` must pass before you open a pull request.
   A change to the web app also runs every browser test, smoke and journeys:
   `pnpm --filter @open-lms/e2e test:e2e` (see `e2e/README.md`).
   - CI on a pull request lints, type-checks, tests and builds only the changed packages and the
     packages that depend on them (`turbo --affected`). A change to a root file every package
     reads (root `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json`, root
     `tsconfig*.json`, `eslint.config.mjs`, `packages/config`, `.nvmrc`, `ci.yml`) checks
     everything. A push to `main` always checks everything.
   - CI runs only the `@smoke` browser tests, capped at 20 per project to keep PR time flat.
     New browser tests go in `e2e/specs/journeys/<feature>/` unless they belong in the smoke
     suite.
4. Never commit customer names, keys, internal URLs, or assets under a paid licence.
5. New dependencies must have a AGPL-compatible licence on the allow-list in `scripts/allowed-licenses.mjs`.
6. A database change edits `packages/db/src/schema.ts` and adds a migration with
   `pnpm --filter @open-lms/db db:generate`; never edit a migration that has already shipped.

To give main a version number, see [Make a release](docs/releasing.md).
