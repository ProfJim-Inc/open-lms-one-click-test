# Make the Open LMS template on Railway

**For trials only.** On 23 December 2026 these services and settings ran on a live Railway account, built
from the source with Railway's command line. The template itself has not been tried yet. One person creates
the template in the [dashboard](https://docs.railway.com/templates/create). Everyone who uses
its link supplies just the first admin's email. For an [existing project](../../docs/deploy.md#railway),
generate the secrets by hand.

## Create the template once

1. In your workspace settings, open **Templates → New Template**. Use **Add New → Docker Image**
   for each row below. Copy the service names exactly, including capitals. Keep the image
   start commands. For private images, enter read-only registry credentials in each image's
   settings. Railway hides them from people deploying the template. Keep them out of Variables.
2. Right-click each service that needs a disk and choose **Attach Volume**. Use a separate
   volume for each mount below. Give the file store room for uploads.
3. In **Settings**, enable public HTTP networking with a Railway domain on `auth`, `web`
   and `api` only. Route each to the port shown. Leave all TCP proxies off. Set the
   [health checks](https://docs.railway.com/deployments/healthchecks) below and use restart
   on failure so the API can retry if Postgres starts late.
4. In each service's **Variables** editor, paste its dotenv block below. Make
   `BOOTSTRAP_ADMIN_EMAIL` on `api` the only required input without a default. Describe it as
   “An email address you control for the first LMS admin”. Leave the generators and references
   intact. Railway fills them in when someone deploys.
5. Choose **Create Template** and copy the template link. Open it and confirm the only value
   to enter is the email before sharing it.

| Service    | Docker image                                 | Network and port             | Volume mount               | Health check                |
| ---------- | -------------------------------------------- | ---------------------------- | -------------------------- | --------------------------- |
| `Postgres` | `postgres:17`                                | Private 5432                 | `/var/lib/postgresql/data` | TCP 5432                    |
| `Redis`    | `redis:7-alpine`                             | Private 6379                 | None                       | TCP 6379                    |
| `files`    | `ghcr.io/profjim-inc/open-lms-files:main`    | Private S3 8333, status 9333 | `/data`                    | HTTP 9333 `/cluster/status` |
| `api`      | `ghcr.io/profjim-inc/open-lms-api:main`      | Public HTTPS to 4000         | None                       | HTTP 4000 `/ready`          |
| `auth`     | `ghcr.io/profjim-inc/open-lms-keycloak:main` | Public HTTPS to 8080         | None                       | HTTP 8080 `/realms/lms`     |
| `web`      | `ghcr.io/profjim-inc/open-lms-web:main`      | Public HTTPS to 3000         | None                       | HTTP 3000 `/health`         |

On `files`, `PORT` points the health check at the status page. The API still uses 8333 for S3.
The API creates the `keycloak` schema before it listens. `KC_WAIT_FOR` waits for that port.
Give `auth` time for the first realm import. The public domains are hostnames, so the blocks
add `https://` for browsers. Calls between services use private names.
They are written out, such as `api.railway.internal`, so keep the service names as they are. Railway's
`RAILWAY_PRIVATE_DOMAIN` can still be empty at the very first deploy, and `auth` then doesn't start.

The public domain on `api` is only for SCORM and cmi5 packages, which need an address of their own.
Everything else there answers 404.

## Service variables

### Postgres

```dotenv
PORT=5432
PGDATA=/var/lib/postgresql/data/pgdata
POSTGRES_USER=lms
POSTGRES_DB=lms
POSTGRES_PASSWORD=${{secret(32)}}
```

### Redis

```dotenv
PORT=6379
```

### files

```dotenv
PORT=9333
S3_ACCESS_KEY_ID=lms
S3_SECRET_ACCESS_KEY=${{secret(32)}}
```

### api

```dotenv
PORT=4000
MIGRATE_ON_START=true
SCORM_CONTENT_ORIGIN=https://${{RAILWAY_PUBLIC_DOMAIN}}
DB_EXTRA_SCHEMAS=keycloak
DATABASE_URL=postgres://lms:${{Postgres.POSTGRES_PASSWORD}}@postgres.railway.internal:5432/lms
REDIS_URL=redis://redis.railway.internal:6379
S3_ENDPOINT=http://files.railway.internal:8333
S3_BUCKET=lms
S3_ACCESS_KEY_ID=${{files.S3_ACCESS_KEY_ID}}
S3_SECRET_ACCESS_KEY=${{files.S3_SECRET_ACCESS_KEY}}
KEYCLOAK_PUBLIC_URL=https://${{auth.RAILWAY_PUBLIC_DOMAIN}}
OIDC_JWKS_URL=http://auth.railway.internal:8080/realms/lms/protocol/openid-connect/certs
OIDC_AUDIENCE=lms-web
LMS_WEB_URL=https://${{web.RAILWAY_PUBLIC_DOMAIN}}
CONNECTOR_SECRETS_KEY=${{secret(43, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/")}}=
BOOTSTRAP_ADMIN_EMAIL=
SIGN_IN_ACCOUNTS_URL=http://auth.railway.internal:8080
SIGN_IN_ACCOUNTS_CLIENT_ID=lms-accounts
SIGN_IN_ACCOUNTS_CLIENT_SECRET=${{auth.SIGN_IN_ACCOUNTS_CLIENT_SECRET}}
REQUIRE_ADMIN_MFA=true
```

### auth

```dotenv
PORT=8080
DATABASE_URL=postgres://lms:${{Postgres.POSTGRES_PASSWORD}}@postgres.railway.internal:5432/lms
KC_DB_SCHEMA=keycloak
KC_WAIT_FOR=api.railway.internal:4000
KC_HOSTNAME=https://${{RAILWAY_PUBLIC_DOMAIN}}
LMS_WEB_URL=https://${{web.RAILWAY_PUBLIC_DOMAIN}}
KC_BOOTSTRAP_ADMIN_USERNAME=admin
KC_BOOTSTRAP_ADMIN_PASSWORD=${{secret(32)}}
BOOTSTRAP_ADMIN_EMAIL=${{api.BOOTSTRAP_ADMIN_EMAIL}}
FIRST_ADMIN_PASSWORD=${{secret(32)}}
SIGN_IN_ACCOUNTS_CLIENT_ID=lms-accounts
SIGN_IN_ACCOUNTS_CLIENT_SECRET=${{secret(32)}}
REQUIRE_ADMIN_MFA=${{api.REQUIRE_ADMIN_MFA}}
```

### web

```dotenv
PORT=3000
HOSTNAME=0.0.0.0
API_BASE_URL=http://api.railway.internal:4000
KEYCLOAK_PUBLIC_URL=https://${{auth.RAILWAY_PUBLIC_DOMAIN}}
OIDC_INTERNAL_ISSUER=http://auth.railway.internal:8080/realms/lms
LMS_WEB_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
```

## Private networking

Use a newer [Railway environment](https://docs.railway.com/networking/private-networking/how-it-works)
with both IPv4 and IPv6. Older environments resolve private names to IPv6 only.

- [The API](../../apps/api/src/index.ts) calls `listen` without a host.
  [Node](https://nodejs.org/api/net.html#serverlistenport-host-backlog-callback) uses `::`
  when IPv6 is available and `0.0.0.0` otherwise.
- [The web image](../docker/next.Dockerfile) runs Next.js standalone. The block sets
  `HOSTNAME=0.0.0.0`. Use `HOSTNAME=::` for the IPv6 wildcard.
- [Keycloak](../docker/keycloak-start.sh) runs in production mode and
  [defaults to `0.0.0.0`](https://www.keycloak.org/server/all-config#category-http).
  `KC_HTTP_HOST=::` listens on IPv6. Keep IPv4 loopback working too, as the setup scripts
  call `127.0.0.1`.
- [SeaweedFS](../docker/seaweedfs-start.sh) starts with `-ip.bind=0.0.0.0`. The image has no
  variable to change that flag. Use a network with private IPv4 for this recipe.

## Deploy a trial

Open the template link, enter `BOOTSTRAP_ADMIN_EMAIL` and deploy. Wait for
`LMS invite client applied.` and `First admin account applied.` in the `auth` log.
Read `FIRST_ADMIN_PASSWORD` in the `auth` variables. Use it with that email at the web
domain's `/admin` page for the [first sign-in](../../docs/deploy.md#first-sign-in).
You need an authenticator app. To go without the one-time code, set `REQUIRE_ADMIN_MFA` to `false`
on `api` before you deploy. `auth` takes it from there.
After you confirm the IT admin role, remove `FIRST_ADMIN_PASSWORD` and `BOOTSTRAP_ADMIN_EMAIL`
from `auth` before removing `BOOTSTRAP_ADMIN_EMAIL` from `api`. Redeploy both and
[check the installation](../../docs/deploy.md#check-the-installation).
