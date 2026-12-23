# 0001: One workspace repo, separate from the Creatium monorepo

## Decision

The open-source LMS lives in its own repository, a pnpm workspace built with Turborepo:
`apps/` for things that run, `packages/` for shared code, `deploy/` for installs.

## Why

- The repo will be public, so nothing private can share its history.
- The web app and the API share schemas and components; one workspace keeps them in step
  and lets CI test a change across all of them.
- The Forge apps are already TypeScript (Next.js and Express), so the code moves over as is.

## Decided since (21 Dec)

- One Next.js app for the learner and admin areas.
- Licence: AGPL-3.0 core, Apache-2.0 for SDKs, commercial licence on request; CLA for outside
  contributions.
- Supabase is replaced (Postgres with Drizzle, Keycloak, MinIO), not shipped.
- Forge base: the deployed branch.
