# Install Open LMS on Kubernetes

The [chart](open-lms) deploys the Express API and Next.js web app. You provide PostgreSQL,
Valkey or Redis, an S3-compatible bucket and Keycloak.

Run all commands from the repository root. The examples use the `lms` namespace and
`$HOME/.config/open-lms/lms-values.yaml`. Replace the example hosts and registry with yours.

You need Kubernetes 1.27+, Helm 3.16+, `kubectl` configured for the cluster and Keycloak
26.8.3 or later. The [install test](install-test.yaml) uses Keycloak 26.8.4.

## 1. Prepare the namespace

1. Create a private directory outside the checkout.

   ```sh
   umask 077
   mkdir -p "$HOME/.config/open-lms"
   ```

2. Run `kubectl create namespace lms` before adding any Secrets.
3. For Ingress, point `lms.example.org` and `api.example.org` at your controller.
4. For HTTPS, create TLS Secrets `lms-tls` and `api-tls` in `lms` for those hosts.
5. For a private registry, create the `registry-credentials` pull Secret in `lms`.
   The values file references it in `imagePullSecrets`.

## 2. Build the images

On `linux/amd64`, you can skip the builds below and use `ghcr.io/profjim-inc/open-lms-api`
and `ghcr.io/profjim-inc/open-lms-web` in step 6 with the same release number
(`v0.2.0`) or full commit SHA as the tag.
The [publishing workflow](../../.github/workflows/publish-images.yml) also publishes
`ghcr.io/profjim-inc/open-lms-keycloak` for external Keycloak deployments and updates the
`main` tag only on the `main` branch.
These packages are private to the organisation, so configure the pull Secret from step 1
with GHCR read access.

To build your own images, use Docker with registry push access and choose the same
revision and a new tag for both images.

```sh
API_IMAGE=registry.example.org/lms/api:2026.12.1
WEB_IMAGE=registry.example.org/lms/web:2026.12.1

docker build -f deploy/docker/api.Dockerfile -t "$API_IMAGE" .
docker build -f deploy/docker/next.Dockerfile --build-arg APP=web -t "$WEB_IMAGE" .

docker push "$API_IMAGE"
docker push "$WEB_IMAGE"
```

## 3. Prepare the external services

1. Create the LMS database. The migration role needs permission to create schemas and
   create or alter LMS objects. If it cannot [create `pg_trgm`](../../packages/db/migrations/0011_people_search.sql),
   have the database administrator install the extension first.
2. For separate migration credentials, create a Secret in `lms` with a `DATABASE_URL`
   for the same database. Set `migrations.existingSecret` to its name. By default
   the Job uses the API Secret.
3. Grant the API role schema and sequence usage, read and write access to LMS tables
   and permission to run LMS functions. With separate roles, include default privileges
   for objects the migration role will create.
4. Provision Valkey or Redis.
5. Create a private bucket named `lms` on your S3-compatible store. Every installation needs a
   bucket of its own: two on one bucket stop each other's long video uploads.
6. Allow the API credentials to list the bucket and read, write and delete objects.
7. Allow DNS and network access from each pod to its dependencies, including PostgreSQL
   from the migration Job. Use certificates the images trust.

## 4. Set up Keycloak

If the `lms` realm already exists, [upgrade it in place](../../docs/deploy.md#upgrade-an-existing-realm)
and skip the import. A realm holds users and sign-in rules.

1. In the Keycloak admin console, choose **Create realm → Browse** and import
   [lms-realm.json](../keycloak/lms-realm.json) once. This sets up the `lms-web` client,
   the `lms-admin` role and the authenticator flows.
   For the LMS look on the sign-in page, also mount [themes/open-lms](../keycloak/themes/open-lms)
   at `/opt/keycloak/themes/open-lms`. Without it, Keycloak shows its own look.
2. In **lms → Clients → lms-web**, save the settings for the web address you will open.

| Client setting                  | With Ingress                | Local port forwarding     |
| ------------------------------- | --------------------------- | ------------------------- |
| Valid redirect URIs             | `https://lms.example.org/*` | `http://localhost:3000/*` |
| Valid post logout redirect URIs | `https://lms.example.org/*` | `http://localhost:3000/*` |
| Web origins                     | `https://lms.example.org`   | `http://localhost:3000`   |

## 5. Create the API Secret

Save `$HOME/.config/open-lms/api.env` with your own values. URL-encode credentials in
connection URLs. A fresh install needs `BOOTSTRAP_ADMIN_EMAIL` for the first IT admin.
Use the email you will verify in Keycloak.

```dotenv
DATABASE_URL=postgresql://lms:PASSWORD@lms-db-rw.data.svc.cluster.local:5432/lms?sslmode=verify-full
REDIS_URL=rediss://default:PASSWORD@valkey.data.svc.cluster.local:6379
BOOTSTRAP_ADMIN_EMAIL=first-admin@example.org
S3_ACCESS_KEY_ID=REPLACE_WITH_ACCESS_KEY
S3_SECRET_ACCESS_KEY=REPLACE_WITH_SECRET_KEY
AWS_REGION=us-east-1
```

Use your bucket's region. Omit the key pair if the pods already have AWS credentials. The
[S3 adapter](../../apps/api/src/storage/s3-store.ts) then uses the AWS SDK credential chain. The bucket needs read, write, delete, list and multipart
upload rights. Set the Ingress limits as described under
[Uploaded videos](../../docs/deploy.md#uploaded-videos).

Create the Secret. Only the API imports all its keys. The migration Job reads only
`DATABASE_URL`. The web app receives none of them.

```sh
kubectl -n lms create secret generic open-lms-secrets \
  --from-env-file="$HOME/.config/open-lms/api.env"
```

## 6. Configure the chart

Save this example as `$HOME/.config/open-lms/lms-values.yaml` with your image references
and service addresses. Omit `imagePullSecrets` for public images.

```yaml
api:
  image: { repository: registry.example.org/lms/api, tag: '2026.12.1' }
web:
  image: { repository: registry.example.org/lms/web, tag: '2026.12.1' }
imagePullSecrets: [{ name: registry-credentials }]
existingSecret: open-lms-secrets
config:
  S3_ENDPOINT: https://seaweedfs-s3.data.svc.cluster.local:8333
  S3_BUCKET: lms
  OIDC_ISSUER: https://id.example.org/realms/lms
  OIDC_AUDIENCE: lms-web
  OIDC_JWKS_URL: ''
ingress:
  enabled: true
  className: traefik
  web:
    hosts: [{ host: lms.example.org, paths: [/], tlsSecretName: lms-tls }]
  api:
    hosts: [{ host: api.example.org, paths: [/], tlsSecretName: api-tls }]
```

1. Set `config.OIDC_ISSUER` to the public realm URL for both apps. It must match the
   token's `iss` exactly.
2. Leave `config.OIDC_JWKS_URL` empty for signing key discovery. For private access,
   use the full certs URL, such as `http://keycloak:8080/realms/lms/protocol/openid-connect/certs`.
3. If the web server needs a private realm URL for token requests, set `webInternalIssuer`
   to it, for example `http://keycloak:8080/realms/lms`. Otherwise it uses the public issuer.
4. Check the web origin. Helm sets `LMS_WEB_URL` from the first web Ingress host and uses
   HTTPS if it has a TLS Secret. Set `webUrl` explicitly if TLS ends upstream.
   **Without Ingress**, omit the `ingress` block and set top-level
   `webUrl: http://localhost:3000` for local sign-in.

Helm sets `API_BASE_URL` to the internal API Service. Omit `ingress.api` to keep it private.
The example exposes all API paths, including health checks. Ingress forwards path prefixes
unchanged. To limit access, list specific prefixes such as `paths: [/me, /groups]`.

SCORM courses are off by default. To turn them on, set `config.SCORM_CONTENT_ORIGIN` and
`config.LMS_WEB_URL` (Helm fills in the web address for the web app only), and add the content
host name to `ingress.api.hosts`. See [SCORM courses](../../docs/deploy.md#scorm-and-cmi5-courses).

## 7. Install the release

The pre-install and pre-upgrade Job runs `node dist/migrate.js` in the API image.
Its default deadline is 240 seconds. For longer migrations, raise
`migrations.activeDeadlineSeconds` and keep Helm's `--timeout` higher. API replicas
run with `MIGRATE_ON_START=false`.

```sh
chart=deploy/helm/open-lms
values="$HOME/.config/open-lms/lms-values.yaml"
helm install open-lms "$chart" -n lms -f "$values" --atomic --timeout 10m
```

Check the rollout with `kubectl -n lms get pods,svc,ingress`. A failed Job blocks
the rollout. Inspect `kubectl -n lms logs job/open-lms-migrate` before retrying or
within 24 hours.

## 8. Check the installation

1. Without Ingress, run `kubectl -n lms port-forward svc/open-lms-web 3000:3000`
   in a separate terminal.
2. Open `https://lms.example.org/` or, for local sign-in, `http://localhost:3000/`.
3. Run `kubectl -n lms port-forward svc/open-lms-api 4000:4000` in another terminal.
4. [Check the installation](../../docs/deploy.md#check-the-installation), including
   `http://127.0.0.1:4000/ready` and the separate bucket test. Readiness checks
   PostgreSQL and an HTTP response from storage. Even a 403 counts.
   Run the bucket test from a pod that can reach your storage: an address such as
   `seaweedfs-s3.data.svc.cluster.local` works only inside the cluster.
5. [Create the first admin](../../docs/deploy.md#create-the-first-admin) in your external
   Keycloak console. Confirm IT admin access after signing back in with a new code.

### Remove the bootstrap email

After confirming IT admin access, delete the `BOOTSTRAP_ADMIN_EMAIL` line from
`$HOME/.config/open-lms/api.env`.

Remove the same key from the live Secret. If you use `devSecret` instead, delete it from
`devSecret.stringData` and run `helm upgrade`, or the next upgrade brings it back.

```sh
kubectl -n lms patch secret open-lms-secrets --type=json \
  -p='[{"op":"remove","path":"/data/BOOTSTRAP_ADMIN_EMAIL"}]'
```

Restart the API after any change to this Secret.

```sh
kubectl -n lms rollout restart deployment/open-lms-api
kubectl -n lms rollout status deployment/open-lms-api
```

## Upgrade and migrate

Run one upgrade per database at a time. Keep migrations compatible with the running version.
Helm rollback cannot undo database changes.

1. Back up PostgreSQL.
2. [Build and push both images](#2-build-the-images) with a new tag.
3. Update both image references in `$HOME/.config/open-lms/lms-values.yaml`.
4. Run the upgrade from the repository root.

   ```sh
   chart=deploy/helm/open-lms
   values="$HOME/.config/open-lms/lms-values.yaml"
   helm upgrade open-lms "$chart" -n lms -f "$values" --atomic --timeout 10m
   ```

5. If you changed `keycloakSession`, [apply the session limits](../../docs/deploy.md#apply-changes)
   using the command from `helm get notes open-lms -n lms` **after** the upgrade.
6. Repeat the [installation checks](../../docs/deploy.md#check-the-installation).

## Email (invites)

Invite emails are off by default. [Email (invites)](../../docs/deploy.md#email-invites) says what
each setting does and how to test it.

1. If the mail server needs a login, add its password to `$HOME/.config/open-lms/api.env`.
   Never put it under `config`. The chart refuses it there.

   ```dotenv
   SMTP_PASSWORD=REPLACE_WITH_MAIL_PASSWORD
   ```

2. Update the Secret from that file.

   ```sh
   kubectl -n lms create secret generic open-lms-secrets \
     --from-env-file="$HOME/.config/open-lms/api.env" --dry-run=client -o yaml |
     kubectl -n lms apply -f -
   ```

3. Add the other settings to `config` in your values file. With email on, the chart asks for
   the web address here too. Every invite link starts with it.

   ```yaml
   config:
     LMS_WEB_URL: https://lms.example.org
     SMTP_HOST: smtp.example.org
     SMTP_PORT: '587'
     SMTP_USER: lms-mailer
     MAIL_FROM: Example School <no-reply@example.org>
   ```

4. [Run `helm upgrade`](#upgrade-and-migrate). A change to `config` restarts the API. After a
   change to the Secret alone, [restart the API](#remove-the-bootstrap-email) yourself.

The chart refuses `SMTP_HOST`, `SMTP_PORT` or `MAIL_FROM` without the other two and
`config.LMS_WEB_URL`. It cannot see the Secret: with `SMTP_USER` set and no `SMTP_PASSWORD`
there, the API stops at start and the rollout fails.

While email is off, the chart gives the API the web app's address, `webUrl` or else the first
`ingress.web` host, so the links admins copy lead there. `config.LMS_WEB_URL` wins over it. With
none of the three, the API makes no invite and says the web address is not set.

## Forgotten passwords

[Forgotten passwords](../../docs/deploy.md#forgotten-passwords) says what the reset does and who can
use it. The chart does not run Keycloak, so its `config` cannot turn this on. Set it on your own
Keycloak in one of two ways.

**With our image,** `ghcr.io/profjim-inc/open-lms-keycloak`, add the mail settings to the container.
Take the password from a Secret in Keycloak's own namespace. This example calls it `keycloak-mail`.

```yaml
env:
  - name: SMTP_HOST
    value: smtp.example.org
  - name: SMTP_PORT
    value: '587'
  - name: MAIL_FROM
    value: Example School <no-reply@example.org>
  - name: SMTP_USER
    value: lms-mailer
  - name: SMTP_PASSWORD
    valueFrom:
      secretKeyRef: { name: keycloak-mail, key: SMTP_PASSWORD }
```

It also needs `KC_BOOTSTRAP_ADMIN_USERNAME` and `KC_BOOTSTRAP_ADMIN_PASSWORD`, the second from a
Secret too. Start a single replica the first time, and scale up once its log says
`LMS password reset turned on.`

**With any other Keycloak 26.8,** mount [themes/open-lms](../keycloak/themes/open-lms) as in
[step 4](#4-set-up-keycloak) and set the realm's **Login theme** to `open-lms`. Then run the script
from the repository root, with Bash 4.4 or later and `kcadm.sh` on `PATH`. The administrator is one
in the `master` realm who can manage the `lms` realm.

```sh
export KEYCLOAK_URL=https://id.example.org KEYCLOAK_ADMIN_USER=REPLACE_WITH_ADMINISTRATOR
export SMTP_HOST=smtp.example.org SMTP_PORT=587 SMTP_USER=lms-mailer
export MAIL_FROM='Example School <no-reply@example.org>'
read -rsp 'Keycloak password: ' KC_CLI_PASSWORD; echo
read -rsp 'Mail password: ' SMTP_PASSWORD; echo
export KC_CLI_PASSWORD SMTP_PASSWORD
bash deploy/keycloak/apply-password-reset.sh
unset KC_CLI_PASSWORD SMTP_PASSWORD
```

It ends with `turned on`. Run it again after a change to the mail server. To turn the reset off, run
it without the mail settings.

## Learning tools (LTI)

Off by default. [Learning tools (LTI)](../../docs/deploy.md#learning-tools-lti) says what each
setting does.

1. Send `/lti` to the API. With the web app at `lms.example.com`, add that host to
   `ingress.api.hosts` with `paths: [/lti]` and the same `tlsSecretName`.
2. Add `LTI_KEY_ENCRYPTION_KEY` to `$HOME/.config/open-lms/api.env` and update the Secret, as in
   step 2 of [Email](#email-invites). The chart refuses it under `config`.
3. Add the address to `config`, then [run `helm upgrade`](#upgrade-and-migrate).

   ```yaml
   config:
     LMS_PUBLIC_URL: https://lms.example.com
   ```

The chart cannot see the Secret. Without the key there, LTI stays off and the API logs why.

## AI assistants (MCP)

Off by default. [AI assistants (MCP)](../../docs/deploy.md#ai-assistants-mcp) has all the steps.
These are the chart's parts of them:

1. Send `/mcp` and `/.well-known/oauth-protected-resource/mcp` to the API. With the web app at
   `lms.example.com`, add that host to `ingress.api.hosts` with both under `paths` and the same
   `tlsSecretName`. `/mcp` covers `/mcp/register` too.
   To save people typing a client ID, also add the sign-in host, such as `auth.example.com`, with
   only `/.well-known/oauth-authorization-server/realms/lms` under `paths`.
2. Add the address to `config`, then [run `helm upgrade`](#upgrade-and-migrate).

   ```yaml
   config:
     MCP_ENABLED: 'true'
     MCP_RESOURCE_URL: https://lms.example.com/mcp
   ```

`config.OIDC_ISSUER` must be the public address of sign-in.

## Other settings

See [values.yaml](open-lms/values.yaml) for defaults, probes, scaling and network policies.
Set `config.DB_EXTRA_SCHEMAS` to a comma-separated list such as `keycloak,audit` to
create extra schemas before migrations. Disable `migrations.enabled` only if another
process applies migrations first.

Set `learner` for the name, logo, theme and coach of the learner pages (`LMS_NAME`, `LMS_LOGO`,
`LMS_LOGO_ON_LIGHT`, `LMS_SIGN_IN_TITLE`, `LMS_SIGN_IN_TEXT`, `LEARNER_THEME`, `LMS_COACH_URL`, `LMS_COACH_NAME`, `LMS_COACH_IMAGE`).

**Development only.** With `devSecret.create=true`, leave `existingSecret` empty and
put the API settings in `devSecret.stringData`. Helm stores them in release history.
After a failed development install, check for a leftover `open-lms-migrate-db` Secret.
