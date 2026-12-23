# Architecture

Everything runs inside the customer's network. The only optional links out are the AI tools
link (Claude or ChatGPT) and [connectors](connectors.md), both off by default.

```
 Learners · Authors · Admins · Managers
            │
   ┌────────┴─────────┐
   │       web        │  One Next.js app (apps/web): learner area + /admin + /admin/setup
   └────────┬─────────┘
            │ HTTP (packages/contracts)
   ┌────────┴─────────┐
   │       api        │  apps/api
   └─┬──────┬──────┬──┘
     │      │      │
 Postgres Redis  MinIO        Keycloak (SSO, SCIM)   Learning record store (xAPI)
     ▲
     │ packages/connectors (learners' own accounts at 10 providers; off by default)
```

## Where the code comes from

| Part                  | Source                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| Learner area          | Existing learner app (forge-frontend), deployed branch as the base                                   |
| Admin area            | New, in the same app and design components (forge-admin as reference)                                |
| LMS API               | New: TypeScript, Express, Zod, Drizzle on Postgres. learner-api and forge-backend are reference only |
| Coach, roleplay       | Link, embed or LTI only in V1. Offline installs get an "internal links only" setting                 |
| Sign-in               | Keycloak                                                                                             |
| Connectors, analytics | Open-source projects, with permissions added                                                         |

## Cloud services and their on-prem replacements

| Today                        | In this repo                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| Supabase (DB, auth, storage) | Postgres (Drizzle) + Keycloak (sign-in, SSO, SCIM) + MinIO. Supabase is not shipped |
| Hosted model APIs            | Optional OpenAI-compatible endpoint the customer runs                               |
| Hosted email                 | The customer's SMTP                                                                 |
