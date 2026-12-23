# Install Open LMS

| Platform                                    | What you install                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------- |
| [Docker Compose](#compose)                  | Development stack on one host                                                          |
| [Helm](../deploy/helm/README.md)            | API and web on Kubernetes. Supply PostgreSQL, Valkey or Redis, S3 storage and Keycloak |
| [Render](#render)                           | Trial stack from `render.yaml`                                                         |
| [Railway](#railway)                         | Trial stack from a dashboard template or in an existing project                        |
| [CapRover](#caprover)                       | Trial stack from a one-click app                                                       |
| [Coolify and Dokploy](#coolify-and-dokploy) | Trial stack from one file with ready images                                            |
| [Vercel](#vercel)                           | Web app only. Requires an existing backend                                             |

**All one-click installs are for trials only.** For production, use infrastructure you control.
No one-click template has been tested live yet. For Railway, only the services were: they ran on a real
account on 23 December 2026, set up without the template.
Run local commands from the repository root.

Keycloak handles sign-in. Its `lms` **realm** holds the LMS users, roles and sign-in rules.
The **issuer** is that realm's public URL. For Keycloak at `https://auth.example.org`,
set `OIDC_ISSUER=https://auth.example.org/realms/lms` on both apps. The API's **audience**
identifies the intended client, `OIDC_AUDIENCE=lms-web`. Use URLs without a trailing slash.
Where a platform hands out Keycloak's address itself, set `KEYCLOAK_PUBLIC_URL` to it on both apps
instead. The issuer is then that address plus `/realms/lms`.

## Compose

Follow the [new install steps](../README.md#run-it-on-one-server-development-setup) through
[creating the first admin](#create-the-first-admin). For an existing install, keep `.env`
and [upgrade first](upgrade.md). Never add `KEYCLOAK_DB` by hand during an upgrade.

This is a development setup. The `keycloak` service runs `start --import-realm` with PostgreSQL.
The `keycloak-db` job creates a separate login and schema. To give that login its own password,
set `KEYCLOAK_DB_PASSWORD` before first start or upgrade. It defaults to `POSTGRES_PASSWORD`.
Editing the file later does not reset either database password.

Every service starts again by itself after a crash or a reboot, if Docker starts with the machine
(`sudo systemctl enable docker`). One you stop with `docker compose stop` stays stopped.

An older install gets this for the web app and the API with its next [upgrade](upgrade.md). For the
other services, run this once after it. It restarts them, so sign-in and courses pause for a minute:

```bash
docker compose -f deploy/compose/docker-compose.yml --env-file "${COMPOSE_ENV_FILE:-.env}" up -d --no-deps --wait \
  postgres valkey storage keycloak
```

With [HTTPS on](#https-on-one-server), add `proxy` to the end of that line. An upgrade leaves the proxy
as it is.

To email invites, add the [SMTP settings](#email-invites) to `.env`. Compose also passes them
to Keycloak for [forgotten passwords](#forgotten-passwords). Email stays off until then.
To launch learning tools, add the [LTI settings](#learning-tools-lti) to `.env`. They are off until
then.

### HTTPS on one server

Compose has a proxy that gets certificates from [Let's Encrypt](https://letsencrypt.org/), renews
them and sends each address to the right service. It is off until you ask for it.

You need a server that the internet reaches on ports 80 and 443, and two names that point at it:
one for the LMS and one for sign-in.

1. Create DNS records for both names, such as `learn.example.org` and `auth.example.org`. Wait
   until they resolve to the server.
2. Open ports 80 and 443 on the server's firewall (443 for TCP and UDP). Nothing else on the server
   may use them.
3. Set these in `.env`. `LMS_WEB_URL` is already there with a local address, so change that line.

   ```dotenv
   COMPOSE_PROFILES=https
   LMS_WEB_URL=https://learn.example.org
   KC_HOSTNAME=https://auth.example.org
   KC_PROXY_HEADERS=xforwarded
   LMS_WEB_PORT=127.0.0.1:3000
   LMS_API_PORT=127.0.0.1:4000
   ```

   The last two keep the plain HTTP ports on the server itself. Leave them in: Docker opens
   published ports even when a firewall such as `ufw` blocks them.

4. Run the start command from the [install steps](../README.md#run-it-on-one-server-development-setup)
   again. On a new install it is the only time you run it.
5. Open `https://learn.example.org`. The first certificate can take a minute.

If a page does not open, read the proxy's log:

```bash
docker compose -f deploy/compose/docker-compose.yml --env-file .env logs proxy
```

A setting that does not fit is named on a line that starts with `ERROR`. A certificate that does not
arrive is almost always DNS or a closed port 80. Fix that before you try again, because Let's
Encrypt limits how often it answers a name.

**What the proxy opens.** The web app, sign-in for the `lms` realm, and the API's addresses for other
systems: `/scim/v2`, `/mcp`, `/lti` and the two under `/.well-known`. Those are on the LMS's own
name, and one more on the sign-in name [tells an assistant its client ID](#ai-assistants-mcp). So use `https://learn.example.org/scim/v2` for `SCIM_BASE_URL`,
`https://learn.example.org/mcp` for `MCP_RESOURCE_URL` and `https://learn.example.org` for
`LMS_PUBLIC_URL`. The rest of the API stays private.

**The Keycloak admin console is closed** to everyone. To open it for your own address, set
`KEYCLOAK_ADMIN_FROM=203.0.113.7` (several with spaces between them, ranges such as
`203.0.113.0/24` too), run the start command and open `https://auth.example.org/admin`. The
scripts in this guide work without it. List public addresses only, never a private range such as
`172.16.0.0/12`: with some Docker setups every visitor reaches the proxy from Docker's own private
address, and the console would then be open to all.

**Your own certificate,** for a network without internet or a certificate your school bought: put
`fullchain.pem` and `privkey.pem` in one folder and set `TLS_CERT_DIR` to its full path. The
certificate must cover every name you use. The proxy then never contacts Let's Encrypt. After you
renew the files, restart the `proxy` service.

**SCORM and cmi5 courses** need a third name on another domain. Point it at the server and set
`SCORM_CONTENT_ORIGIN=https://lms-content.example.net`. One name is shared by all packages, so read
[what that means](#scorm-and-cmi5-courses) first. A name for each package
(`https://*.lms-content.example.net`) needs your own wildcard certificate in `TLS_CERT_DIR`.

The proxy tells browsers to use only HTTPS for these names for a year.

### Your own reverse proxy

To use a proxy you already have, leave `COMPOSE_PROFILES` out and set the other five lines of step 3.
Compose uses `KC_HOSTNAME` for both apps' issuers and `LMS_WEB_URL` for web sign-in and redirects.

Route HTTPS to `web:3000` and `keycloak:8080` on the Compose network. A proxy on the host
can use `127.0.0.1` on those ports. Overwrite incoming `X-Forwarded-*` headers with the
public host, HTTPS scheme and port 443. Restrict the Keycloak admin console. The web server calls
`api:4000` directly. The [Caddyfile](../deploy/compose/Caddyfile) shows which paths to open.
To use [SCORM courses](#scorm-and-cmi5-courses), also route their content host to `api:4000`.
They stay off until you set `SCORM_CONTENT_ORIGIN`.

**Importing many people** sends a CSV file of up to 5 MB to `web`. For 20,000 people the answer can
take a minute, and longer on a slow server. Let the proxy take the file and wait 5 minutes:

| Proxy                                                                  | Settings                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| nginx                                                                  | `client_max_body_size 6m; proxy_read_timeout 300s;`                                                           |
| nginx's ingress controller, as `ingress.annotations` of the Helm chart | `nginx.ingress.kubernetes.io/proxy-body-size: 6m` and `nginx.ingress.kubernetes.io/proxy-read-timeout: '300'` |
| The proxy of `COMPOSE_PROFILES=https`                                  | None. It sets no limit of its own.                                                                            |

Keep a larger body size if you already set one. Unless you change it, nginx and its ingress controller
refuse files over 1 MB and stop waiting after 60 seconds. When only the waiting ends, the import still
finishes, and the page finds out by itself what was saved.

### Free disk space

Have at least 15 GB free before the first install. The images and the build take about 8 GB, and
at least 6 GB have to be free once the LMS runs, or it takes no course packages. The bundled file
store leaves the last 3 to 5 GB of the disk empty, so the more you have free, the more it holds:

| Free when the LMS starts | Files it takes    |
| ------------------------ | ----------------- |
| 5 GB or less             | None, or very few |
| 6 GB                     | About 1 GB        |
| 8 GB                     | About 3 GB        |
| 12 GB                    | Almost 7 GB       |

When it has no room for a file, the upload fails and nothing is added. The person reads that the
storage may be full, and the API's log says `a file was not stored, check the free disk space`.
Files stored before stay, and learners can still open them. Make room until more than 6 GB are
free, wait a minute and try again. No restart is needed.

The one-click platforms give the file store a disk of its own, 10 GB on Render. There it takes
files until that disk is full. A store on a completely full disk can fail to start again, with its
files intact. Make the disk larger, then start it again.

## Render

The [Blueprint](../render.yaml) is the deployment file. It defines `web`, `api`, `auth`
(Keycloak), `files` (SeaweedFS), `cache` (Valkey) and `lms-db` (PostgreSQL 17).
Check the cost of all six resources, including database storage and the `files` disk,
before deploying.

Learner records are stored in the Render account that deploys it. For production, use
infrastructure you control. On an existing install, redeploy `auth` from the updated
Dockerfile to get the fix for CVE-2026-127227.

1. [Open the Render deployment](https://render.com/deploy?repo=https://github.com/ProfJim-Inc/open-lms)
   with access to the repository.
2. Enter the first admin's real email address. It is the only thing Render asks for, as
   `BOOTSTRAP_ADMIN_EMAIL`. An invalid address stops the API before `auth` can start.
3. Deploy the Blueprint and wait until every service is live. The services take their public
   addresses from each other, and Render generates the secrets.
4. In the Render dashboard, open `auth` > **Environment** and copy `FIRST_ADMIN_PASSWORD`. It works
   for the first sign-in only.
5. Open `<web URL>/admin` and follow the [first sign-in](#first-sign-in) with the email address and
   that password. Have an authenticator app ready on your phone.
6. Remove `FIRST_ADMIN_PASSWORD` and `BOOTSTRAP_ADMIN_EMAIL` from `auth`, and `BOOTSTRAP_ADMIN_EMAIL`
   from `api`. They have done their work: `auth` makes this account once, and a restart does not
   bring back one you deleted.
7. [Check the installation](#check-the-installation), including the private `files` bucket.

If you cannot sign in, look for `First admin account applied.` and `applied LMS_WEB_URL to lms-web`
in the `auth` log. If the first line is missing, [create the account](#create-the-account) from a
shell instead.

**Inviting people works at once.** An invite makes the person's
[sign-in account](#accounts-made-by-an-invite). Email is off until you add the
[SMTP settings](#email-invites) to `api`, so pass on the link the invite shows. Add them to `auth`
too for [forgotten passwords](#forgotten-passwords).

**SCORM and cmi5 courses** stay off until you [set their content host](#scorm-and-cmi5-courses).

**Your own domains.** Render's own addresses are set for you. For another one:

- **The web app:** set `LMS_WEB_URL` on `web`, `api` and `auth`.
- **Sign-in:** set `KC_HOSTNAME` on `auth` to the full address, such as `https://auth.example.org`, and
  `OIDC_ISSUER` on `api` and `web` to that address plus `/realms/lms`.

Redeploy the three services. A later sync of the Blueprint keeps these values. It only sets
`LMS_WEB_DEFAULT_URL`, which counts while `LMS_WEB_URL` is not set.

**An install from the older Blueprint** keeps its own `OIDC_ISSUER`, which wins over the new
`KEYCLOAK_PUBLIC_URL`. Render does not ask for anything again.

Schedule [backups](backup.md#take-a-backup) on the private network with PostgreSQL 17
clients and AWS CLI v2. The API image lacks `pg_dump`.
Set `PGHOST` to the private `lms-db` host and `S3_ANONYMOUS=false` for signed access.
The [nightly recovery test](../.github/workflows/backup.yml) uses a disposable stack.

## Railway

Follow the [Railway recipe](../deploy/one-click/railway.md) once to create a template in
the dashboard. To deploy a trial from its link, enter only `BOOTSTRAP_ADMIN_EMAIL`.

**In an existing project**, use the recipe's images, network settings, volumes and variable
blocks. Keep existing credentials, data paths and private database and Redis URLs. Before
pasting, replace each `${{secret(32)}}` with the existing value or a fresh result from
`openssl rand -hex 32` in a private terminal. Keep the service references so each secret
reaches both ends. Adjust service names to match your project. If you set `OIDC_ISSUER`
on an older install, it still takes precedence over `KEYCLOAK_PUBLIC_URL`.

If the project already has an admin, leave out `BOOTSTRAP_ADMIN_EMAIL` and `FIRST_ADMIN_PASSWORD`.
Otherwise, enter the first admin's email on `api`. Start the data services and `files`,
then `api`, then `auth` and `web`. For a new admin, follow the recipe's
[first sign-in steps](../deploy/one-click/railway.md#deploy-a-trial).

The recipe uses the public domain of `api` for [SCORM and cmi5 courses](#scorm-and-cmi5-courses).
To email invites, add the [SMTP settings](#email-invites) to `api` after deployment.
Set them on `auth` too for [forgotten passwords](#forgotten-passwords).

## CapRover

Use a Linux amd64 server with pull access to the four Open LMS images. Open
**One-Click Apps/Databases → TEMPLATE** and paste [caprover.yml](../deploy/one-click/caprover.yml).
Name the trial, enter `BOOTSTRAP_ADMIN_EMAIL` and keep the generated values.
**Enable HTTPS on both the web and auth apps. Sign-in only works after that.**

The file requests `restart: always` because the API exits if Postgres starts late. The API
retries file setup for about ten minutes. Keycloak waits for the API port before starting.
If setup stalls, check the data services, restart `api` and then `auth`.

Wait for `First admin account applied.` in the `auth` log. Read `FIRST_ADMIN_PASSWORD` in that
app's environment and follow the [first sign-in](#first-sign-in). Then
[check the installation](#check-the-installation).

Leave the mail settings empty during setup. To email invites, set the [SMTP settings](#email-invites)
on the `api` app. Set them on `auth` too for [forgotten passwords](#forgotten-passwords).

## Coolify and Dokploy

One file installs the whole LMS from ready images:
[deploy/one-click/docker-compose.yml](../deploy/one-click/docker-compose.yml). The server needs
no checkout or build.

**Before you start:**

- A server with 4 GB of memory, with Coolify or Dokploy on it.
- **HTTPS for two names,** one for the web app and one for sign-in. Sign-in does not work over plain
  HTTP on a public name.
- While our images are private, a token that may read packages on `ghcr.io`. **Coolify:** run
  `docker login ghcr.io` on the server, as the user Coolify connects with (usually `root`).
  **Dokploy:** add the registry in Dokploy itself. It doesn't use the server's own login.

### Coolify

1. Set a **wildcard domain** that starts with `https://` on the server, so new services get HTTPS names.
2. Create a resource of the type **Docker Compose Empty** and paste the file.
3. Under **Environment Variables**, enter the first admin's real address as `BOOTSTRAP_ADMIN_EMAIL`.
   Coolify makes the two addresses and all passwords itself.
4. Check that the domains of `web` and `auth` start with `https://`, then deploy.

### Dokploy

1. In a checkout of this repository, run `node scripts/dokploy-import.mjs` and copy what it prints.
2. Create an empty **Compose** service. Under **Advanced**, paste the text at **Import**.
3. Under **Environment**, enter the first admin's real address as `BOOTSTRAP_ADMIN_EMAIL`. For your own
   domains, also change `SERVICE_URL_WEB` and `SERVICE_URL_AUTH`. Both must start with `https://`.
4. Under **Domains**, edit both `web` and `auth`: enter your own domain if you have one, turn on **HTTPS**
   and choose **Let's Encrypt** as the **Certificate Provider**. Then deploy.

Use two domains of your own if you can. For a trial, the `sslip.io` names that Dokploy makes also work.
Dokploy notes there that HTTPS has no effect on them, but on version 0.31.13 both names got a
Let's Encrypt certificate, and sign-in worked.

### After the deployment

1. Wait until every service is healthy. The first start takes a few minutes.
2. Copy `SERVICE_PASSWORD_FIRSTADMIN` from the environment variables. It works for the first sign-in only.
3. Open `<web URL>/admin` and follow the [first sign-in](#first-sign-in).
4. [Check the installation](#check-the-installation).

If you cannot sign in, look for `First admin account applied.` in the `auth` log.
SCORM and cmi5 courses stay off.

Invites work at once. Pass on the link yourself until you add the [SMTP settings](#email-invites)
to the project's environment variables. The file passes them to `api` for invites and to `auth`
for [forgotten passwords](#forgotten-passwords).

Set `OPEN_LMS_VERSION` to a commit's full SHA to stay on one version. The default, `main`, is the newest.
Updating is a new deployment that pulls the images again. Take a [backup](backup.md#take-a-backup) first.

**An install that runs [deploy/compose](../deploy/compose/docker-compose.yml) on one of these platforms**
stays on that file: the new one starts with an empty database. Keep [upgrading it](upgrade.md) as before.

## Vercel

Use only with an existing API and Keycloak. Set the [web sign-in variables](#web-sign-in)
on the web project. Register its public URL on `lms-web` before you
[create the first admin](#create-the-first-admin) on the backend.

## Check the installation

1. Open the API readiness URL for your platform.

   | Platform          | URL                                                           |
   | ----------------- | ------------------------------------------------------------- |
   | Compose           | `http://localhost:4000/ready` on the host                     |
   | Coolify, Dokploy  | None needed: `api` is only healthy once `/ready` answers      |
   | Helm              | `http://127.0.0.1:4000/ready` through the port forward        |
   | Render            | `https://<api host>/ready`                                    |
   | Railway, CapRover | `http://<private api host>:4000/ready` on the private network |

   Expect `"ready":true`. This checks PostgreSQL and an HTTP response below 500 from
   storage. Even 403 or 404 counts. It does not check the bucket, Redis or sign-in.

2. Check the bucket. The API creates it at startup if it is missing. On the Compose host,
   run `curl -fsS http://127.0.0.1:8333/lms`.
   For signed access, follow the [private storage steps](#private-storage).
3. Open `<web URL>/admin` in a signed-out browser. You should see **Sign in**.
   On upgrades, sign back in and verify your admin role in the **Account** menu.

### Private storage

Use AWS CLI v2 on a machine or job with access to the store. Substitute your region and
bucket if different.

1. Set `S3_ENDPOINT` to the storage URL, for example `http://<private files host>:8333`.
2. Provide the API's credentials securely. The AWS CLI reads `AWS_ACCESS_KEY_ID` and
   `AWS_SECRET_ACCESS_KEY`. On Render, Railway and CapRover, use the values of `S3_ACCESS_KEY_ID`
   and `S3_SECRET_ACCESS_KEY` on `files`.
3. Check access. This command should exit with status 0.

   ```sh
   aws --region us-east-1 --endpoint-url "$S3_ENDPOINT" s3api head-bucket --bucket lms
   ```

## Create the first admin

Use a local Keycloak account for setup. [Connect school sign-in](sign-in-saml.md) later.
Set `BOOTSTRAP_ADMIN_EMAIL` on the API before starting it. The API grants the LMS
`it_admin` role to that address at startup and links the account on a verified email match.
Self-registration is off. The Keycloak `master` administrator manages sign-in. In the
`lms` realm, the `lms-admin` role requires a one-time code (OTP). To go without it,
[turn it off](#turn-it-off-for-admins) before you create the account.

Use the full Keycloak and web URLs, including the scheme. On local Compose these are
`http://localhost:8080` and `http://localhost:3000`.

### Create the account

Only do this for an address you know belongs to the first admin. The command marks it as verified.

- **Compose:** run `bash scripts/first-admin.sh` from the repository root on the Docker host. It uses
  the address the running API has.

- **[Render](#render), [Railway](#railway), [CapRover](#caprover) and
  [Coolify and Dokploy](#coolify-and-dokploy)** make the account at the first start. Each section
  says where to read its password. If that fails, run the command below in a shell of the `auth`
  service, with the address the API has.

  ```bash
  BOOTSTRAP_ADMIN_EMAIL=admin@example.org bash /opt/keycloak/bin/create-first-admin.sh
  ```

- **Helm:** [create the account by hand](#create-the-account-by-hand) in your own Keycloak.

The command gives the account the `lms-admin` role and prints a temporary password once. With
`REQUIRE_ADMIN_MFA=false` in its environment it leaves that role out. If the address already has an
account, it stops and changes nothing. It needs the Keycloak administrator from the install, so run it
before you [replace that administrator](#replace-the-temporary-administrator).

If you stopped the command, or lost the password before the first sign-in, delete the account under
**Users** in the [Keycloak console](#create-the-account-by-hand) and run the command again. On
Compose the command can finish inside the container after you press Ctrl+C.

### First sign-in

With [the one-time code off](#turn-it-off-for-admins), skip the QR code and step 4.

1. Open `<web URL>/admin`, select **Sign in** and use the email address and temporary password.
2. Enter your first and last names. The LMS takes your name from here at the first sign-in.
3. Scan the QR code in an authenticator app and enter the code it shows. Then choose your own
   password.
4. Setting up the app does not open the admin pages yet, so the LMS sends you back for a code.
   Wait for a **fresh code** in the app and enter it. If you are not asked, sign out and sign in
   again.
5. Open the **Account** menu. Confirm **Roles** includes **IT admin** (`it_admin` in
   the API's `GET /me` response). If missing, keep the settings and check
   [two-step sign-in](#two-step-sign-in-for-admins).
6. Only after that check, remove the first admin settings.
   - On Render, Railway and CapRover, remove `FIRST_ADMIN_PASSWORD` and `BOOTSTRAP_ADMIN_EMAIL`
     from `auth` and redeploy it. Then remove `BOOTSTRAP_ADMIN_EMAIL` from `api` and redeploy it.
   - On Coolify and Dokploy, remove the `FIRST_ADMIN_PASSWORD` line from `auth` and the
     `BOOTSTRAP_ADMIN_EMAIL` lines from `auth` and `api` in the Compose file. Clear
     `SERVICE_PASSWORD_FIRSTADMIN` and `BOOTSTRAP_ADMIN_EMAIL` in the project and redeploy.
   - On Compose clear `BOOTSTRAP_ADMIN_EMAIL` in `.env` and rerun the [start command](../README.md#run-it-on-one-server-development-setup).
   - For Helm, [update the Secret and restart the API](../deploy/helm/README.md#remove-the-bootstrap-email).
7. [Replace the temporary Keycloak administrator](#replace-the-temporary-administrator)
   if you used one.
8. On one-click installs, set `KC_ADMIN_CONSOLE=off` and redeploy `auth` if you turned it on.
   Keep the Compose console private. Helm users can restore their usual access restrictions.

### Accounts for other people

The API can make each person's account [when they are invited](#accounts-made-by-an-invite).
The one-click trials set this up for you. Without it, or for someone who is not invited,
use the command below.

Until school sign-in is connected, or for someone outside it, the same command creates an account
for one more person. Only use an address you know is theirs, because it is marked as verified.

```bash
bash scripts/first-admin.sh person@example.org
```

- **To let them in,** also add the person under **People** with the same address. Without that they
  can sign in, but the LMS tells them they are not on the list.
- **On hosted installs with shell access**, run
  `bash /opt/keycloak/bin/create-first-admin.sh person@example.org` in the Keycloak container.

**Do not use it for anyone who will sign in through a school, company or LDAP directory.** The
command cannot see a school account that has never signed in, so it would make a second, local
account. With LDAP, the directory sync then fails for that person.

It prints a temporary password once. Give it to the person by phone or in person, not in the same
message as the address. They choose their own at the first sign-in. If the temporary password no
longer works for them, someone else may have used it: delete the account and start again.

An address that already has an account is refused and nothing changes.

#### Someone with an admin role

This is for `admin`, `it_admin` and `auditor`. Add `--admin` after the address. The account then
gets the `lms-admin` role, so Keycloak asks for a one-time code. Whoever uses the temporary password
first also sets up that code, so give the LMS role last:

1. Add the person under **People** without an admin role, and give them the password.
2. Ask them whether their first sign-in worked.
3. Only then give them their admin role in the LMS.
4. They open the LMS again, choose **Admin area** in their account menu (or open `<web URL>/admin`) and
   enter a new code from the app. Their admin pages open after this.

For someone who already has an account and becomes an admin later, see
[two-step sign-in for admins](#two-step-sign-in-for-admins) instead.

#### Accounts made by an invite

With the settings below, inviting someone under **People** also makes their sign-in account,
and sending the invite again makes it if it is missing. The account has the invited address as its
username, is marked as verified and has no password. The person chooses their password on the page
their invite link opens, then signs in as usual. Nobody runs a command, and no temporary password
is passed on. [How it works](architecture/invite-sign-in-accounts.md) has the routes, the rules and
what was tested.

**Leave it off if people sign in through a school, company or LDAP directory.** The API cannot see
a directory account that has never signed in, so it would make a second, local account, as the
command above would.

| Variable on the API              | What it is                                                         | Default                    | Example                |
| -------------------------------- | ------------------------------------------------------------------ | -------------------------- | ---------------------- |
| `SIGN_IN_ACCOUNTS_URL`           | Keycloak's base address, as the API reaches it. No `/realms/` part | None                       | `http://keycloak:8080` |
| `SIGN_IN_ACCOUNTS_CLIENT_ID`     | The service client the API signs in as                             | None                       | `lms-accounts`         |
| `SIGN_IN_ACCOUNTS_CLIENT_SECRET` | That client's secret. Keep it where the install keeps its secrets  | None                       | `<client secret>`      |
| `SIGN_IN_ACCOUNTS_REALM`         | The realm the accounts are made in                                 | The realm in `OIDC_ISSUER` | `lms`                  |
| `SIGN_IN_ACCOUNTS_ADMIN_ROLE`    | The realm role that makes Keycloak ask for a one-time code         | `lms-admin`                | `lms-admin`            |

The API reads these once, at start, so restart it after a change. An empty value counts as not
set. The first three are needed. With none set it is off. With only some set it is also off, and
one warning at start names the missing ones. An address that is not an http(s) address stops the API at start. Without
`OIDC_ISSUER`, the realm is read from `OIDC_JWKS_URL`, then `OIDC_REALM`.

- **Compose.** Put the first three in the root `.env`, then start the stack again. The address is
  `http://keycloak:8080`, and the secret can be the output of `openssl rand -hex 32`. Keycloak makes
  the client itself.
- **Helm.** Put them all in the API Secret, as for the
  [mail password](../deploy/helm/README.md#email-invites). The chart's `config` does not take them.
- **Render, Railway, CapRover, Coolify and Dokploy** set the first three for you. Copy each link
  from the invite until you set up [email](#email-invites).

**Our Keycloak image and the Compose file make the service client at start-up** when
`SIGN_IN_ACCOUNTS_CLIENT_ID` and `SIGN_IN_ACCOUNTS_CLIENT_SECRET` are set on Keycloak as well. Its
log then says `LMS invite client applied.`

- **A new secret:** change it in both places and restart both. The old one stops working.
- **The secret** is 24 to 200 letters, digits or `. _ ~ + / = -`. The ID is lower case.
- **A client that is already there** is only used if Keycloak made it this way, or if you made it by
  hand with the steps below and set its own secret here. Any other keeps its secret and gets no
  rights, such as `lms-web` or the client of another system, and the log says so.
- **It needs the administrator** Keycloak was started with. If you
  [replaced it](#replace-the-temporary-administrator), the new one needs `manage-clients` and
  `manage-users` on the `lms-realm` client.
- **Turning this off again** leaves the client in Keycloak. Remove it there, in the list of **Clients**.

With any other Keycloak, create the service client once by hand. It may manage the accounts of its
own realm and nothing else:

1. Sign in at `<Keycloak URL>/admin` as an administrator and select the `lms` realm.
2. Under **Clients → Create client**, enter the client ID, for example `lms-accounts`.
3. Turn **Client authentication** on. Under **Authentication flow**, tick **Service accounts
   roles** and untick everything else, so nobody can sign in through this client.
4. Save without a redirect address.
5. Open the client's **Client scopes** tab, choose **Add client scope**, pick `kc-admin-api` and
   add it as **Default**. From Keycloak 26.8.2 the admin API takes only a token that carries this
   scope, and a new client does not get it. The scope gives no rights by itself: the role in the
   next step still decides what the client may do. On an older Keycloak that has no such scope,
   skip this step.
6. Under **Service accounts roles → Assign role**, filter by clients and assign `manage-users` of
   `realm-management`. Assign nothing else. With the scope above, that one role is all the API's
   calls need in Keycloak 26.8: finding and making an account, reading its credentials and
   roles, giving it an ordinary realm role such as `lms-admin`, and setting a password. It cannot
   give out `realm-management` roles it does not hold itself. **Whoever has this client's secret
   can take over any account in the realm, admins included,** so keep it only on the API and
   replace it if it may have leaked.
7. Under **Credentials**, copy the client secret into `SIGN_IN_ACCOUNTS_CLIENT_SECRET`.

Restart the API. Its log says `invite accounts are on`. Then invite an address you own and open the
link.

If no account appears, look for `invite account request failed` in the API's log. With
`status: 401` at the step `lookup` the `kc-admin-api` scope is missing from the client. With
`status: 403` the role is missing: check `manage-users`, and if it is there also assign
`view-users`. With `status: 401` at the step `token` the client ID or secret is wrong. After
adding the scope or the role there is nothing to restart: the API asks for a new token at its next
call.

- **The password** is 8 to 128 characters, and any password policy of the realm applies on top.
  It can be chosen once. After that the link never changes it. See
  [forgotten passwords](#forgotten-passwords).
- **Someone invited as an admin, IT admin or auditor** gets the `lms-admin` role on their account as it is
  made, before it has a password. Keycloak then asks them to set up a one-time code at their
  first sign-in, and the LMS gives them their admin role. If the role could not be given, the log
  says `invite account role failed`, and the page takes no password until it can: check that the
  realm has the role and the client the right above, then send the invite again.
- **Someone given one of these roles later,** under **People** or **Roles**, gets `lms-admin` on
  the account they have, and the page says so. Someone who has signed in is found by the account
  they signed in with, even if its email has changed in Keycloak. If a school's or company's sign-in is linked to that
  account, it is left alone, and the page says that someone must check the device first. The LMS role is
  given either way. See [two-step sign-in for admins](#two-step-sign-in-for-admins).
- **With [the one-time code off](#turn-it-off-for-admins),** no account gets `lms-admin`, and the pages
  say nothing about a code.
- **An address that already has an account** keeps it. One that can already be signed in to is
  never changed by an invite, not even for the role: the page tells the person to sign in. For an
  admin among them, remove the LMS role under **People** and give it again, or assign `lms-admin` by
  hand. One with no password yet gets its first one through the link.
- **With email off,** whoever sent the invite holds the link, so they could choose the person's
  first password. That is the same trust as passing on a temporary password by hand.
- **Keycloak not reachable.** The invite is still saved and sent, and the API logs
  `invite account failed`. Once Keycloak is back, opening the link makes the account, and so does
  sending the invite again. Until then the command above works.
- **A cancelled invite** does not remove the account, and the API never deletes one. Leave it
  unless you are sure: the invite may have used an account that was there before, and a new one
  may already have a password. Remove an account by hand only when all of this holds, and
  otherwise keep it:
  1. It was made for this invite. The API log has `invite account created` for that person, and
     in Keycloak **Users**, the account's **Details** show it was created at that time.
  2. It has no way in. Its **Credentials** and **Identity provider links** tabs are empty.
  3. It was never used. Its **Sessions** tab is empty, and the person never signed in: under
     **People** in the LMS they are deactivated without ever having been active.

### Create the account by hand

Use this for your own Keycloak, or when the command does not fit.

1. Sign in at `<Keycloak URL>/admin` as an administrator.
   - On Compose, use `admin` and `KEYCLOAK_ADMIN_PASSWORD`.
   - On one-click installs, first set `KC_ADMIN_CONSOLE=on` on `auth`. On Coolify and Dokploy,
     add it to the `auth` environment in the Compose file. Redeploy and use `admin` and
     `KC_BOOTSTRAP_ADMIN_PASSWORD`.
2. Select the `lms` realm.
3. Under **Users → Add user**, enter the person's first and last names. Use the exact
   `BOOTSTRAP_ADMIN_EMAIL` as both username and email.
4. Once you have confirmed ownership, turn on **Email verified** and select **Create**.
5. Under **Role mapping → Assign role**, assign the `lms-admin` realm role to that user. Skip this
   only with [the one-time code off](#turn-it-off-for-admins).
6. Under **Credentials → Set password**, save a unique password with **Temporary** on.
7. Continue with the [first sign-in](#first-sign-in).

For recovery, set `BOOTSTRAP_ADMIN_EMAIL` and restart the API only if no active IT admin
with a direct grant has signed in. A group grant does not block recovery. For a lost
device, use [authenticator recovery](#recover-a-lost-authenticator).

### Organisation setup

Open `/admin/setup` in the web app to name your organisation and save your choices for
sign-in, people and content. You can return to the page to change them.

An IT admin (`platform.manage`) can read their organisation's setup with `GET /admin/setup`.
A new organisation starts at version `0` with `completedAt` and `choices` both `null`.
Existing organisations on upgrade and the sample organisation have a completion date
but no saved choices.

Send `name`, `choices` and the version you read to `PUT /admin/setup`. A first save might look like this.

```json
{
  "name": "North School",
  "choices": { "signIn": "password", "people": "csv", "content": "empty" },
  "version": 0
}
```

This saves the answers and the organisation name. Connecting a sign-in provider, syncing
people and importing content are separate steps. A change raises the version and keeps the
first completion date. Repeating the current answers changes nothing. If the API returns
`409`, read the latest answers before saving again.

## Web sign-in

The web app signs people in through Keycloak using OpenID Connect (OIDC). The `lms-web`
client uses PKCE, which ties the sign-in code to the request that started it.
The web server keeps tokens in HTTP-only cookies and renews them during use.
**Sign out** ends the Keycloak session. A school's own session may remain active.

| Variable on `web`      | Value                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `API_BASE_URL`         | API address reachable from the web server, for example `http://api:4000`. A bare `host:port` also works |
| `OIDC_ISSUER`          | Same public realm URL as the API                                                                        |
| `LMS_WEB_URL`          | Web origin (scheme, host and optional port). Open this exact address in the browser                     |
| `OIDC_INTERNAL_ISSUER` | Optional private realm URL for token requests, for example `http://keycloak:8080/realms/lms` on Compose |

Use HTTPS outside localhost. Allow 8 KB of headers in both directions at the proxy.
If sign-in is unavailable, check the web log for a missing setting. The `/auth/sign-in`
route accepts `returnTo` (a local path), `email` and `provider` (a school's alias).

Two limits to know:

- Keep **Revoke Refresh Token** off in Keycloak, as it is in the bundled realm. Several web
  servers, or a tab that was asleep, can use the same refresh token twice. With the switch on,
  Keycloak would refuse the second use and the person would look signed out.
- The access token names every group of the person, and the cookies hold about 100 groups with
  paths of 30 characters. Someone in more groups cannot sign in, and the web log says that the
  token is too long.

On each start with `LMS_WEB_URL` set, [the Keycloak script](../deploy/docker/keycloak-start.sh)
**replaces** all three lists and the **Home URL** under **Clients → lms-web**. For
`https://learn.example.org`, both **Valid redirect URIs** and **Valid post logout redirect URIs** must contain
`https://learn.example.org/*`. **Web origins** must contain `https://learn.example.org`.
**Home URL** is `https://learn.example.org`: it is where the **Go to the LMS** button leads after a
person changes their password, and on Keycloak's error pages. Without it there is no button.
If the log says `failed to apply LMS_WEB_URL`, check the [credentials](#apply-changes).
To manage multiple origins by hand, unset `LMS_WEB_URL` on Keycloak only after import.
Keep the web app's value. On Compose this requires a service override.

## Uploaded videos

Authors upload video files through the API, which keeps them in the S3 bucket. The bucket stays
private: browsers never talk to it. The API makes the bucket at start if it is missing.

Give every installation a bucket of its own. Once an upload is a day old, the clean-up stops it unless
its own database knows it, so two installations on one bucket would stop each other's long uploads.

| Setting                                    | Default              | Effect                                                             |
| ------------------------------------------ | -------------------- | ------------------------------------------------------------------ |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | AWS credential chain | Keys for the bucket.                                               |
| `S3_ANONYMOUS`                             | `false`              | `true` sends unsigned requests, for the Compose development store. |
| `VIDEO_MAX_BYTES`                          | 20 GiB               | Largest file an author can upload, up to 80,000 MiB.               |

Learners load a video from the web app, which passes it on from the API. A reverse proxy in front of
either has to let these requests through:

- An upload arrives as `PUT` requests of up to 8 MiB each, so allow a request body of 8 MiB. For
  nginx: `client_max_body_size 9m; proxy_request_buffering off;`. An upload from the admin pages goes
  through the web app first, so set the same for the web app's host.
- Playback is streamed as the player takes it. One answer can carry a whole video and stay open while
  it plays, so do not limit how long an answer may take. For nginx: `proxy_buffering off;`.
- `/media/videos/<token>` on the API and `/learner-api/media/videos/<token>` on the web app play a
  video for whoever holds the address, for a few hours at most. Keep both paths out of the proxy's
  access log, and out of any cache.

Leave room on the storage disk for the videos: the 10 GB disk of a Render trial fills quickly.

## SCORM and cmi5 courses

An uploaded SCORM or cmi5 package is someone else's web page with scripts in it. It plays from a host
name of its own, so those scripts can reach neither the LMS's cookies nor its API. These courses
stay off until that host name is set on the API; both kinds share the setting:

```dotenv
SCORM_CONTENT_ORIGIN=https://*.lms-content.example.net
LMS_WEB_URL=https://lms.example.com
```

1. Point `*.lms-content.example.net` at the **API** service, with a wildcard TLS certificate. The
   `*` stands for a package's id, so every package has a host name of its own. The API tells
   content from its own requests by the `Host` header, so the proxy must pass it on. No second
   service or port is needed. With Helm, add the name to `ingress.api.hosts`.
2. Set `LMS_WEB_URL` to the web app's address. It is the only page that may show the content.
3. Let the proxy take bodies of 512 MB on the API, for the upload. For nginx that is
   `client_max_body_size 512m` and, with its ingress controller, the annotation
   `nginx.ingress.kubernetes.io/proxy-body-size: 512m`. Give the request up to an hour.
   An upload from the admin pages goes through the web app first, so give the web app's host the
   same size and time.

The development Compose file and `.env.example` set `http://127.0.0.1:4000`, which is right for
trying the LMS on one computer. There the API answers at `http://localhost:4000`, not at
`http://127.0.0.1:4000`. On a real domain, set both values above. While `LMS_WEB_URL` is a real
address and the content address is still a local one, SCORM courses stay off, because learners would
be sent to their own computer.

A name under `*.lms-content.example.net` that is not a package's gets a 404.

Without a wildcard certificate, set one plain name: `https://lms-content.example.net`. All
packages then share it, and the scripts of one can reach what another keeps in the browser and,
in some cases, the address of another course the same person has open. Do that only when you
trust everyone whose packages you upload.

Use a domain that shares nothing with the LMS's: `lms-content.example.net` next to
`lms.example.com`, not `content.lms.example.com`. A browser counts names under one domain as the
same site: it sends cookies along with their requests, and content at `content.example.com` can
set cookies that reach `lms.example.com`. The API refuses a content host that
is the host of `LMS_WEB_URL`, `LMS_PUBLIC_URL` or `OIDC_ISSUER`, or above or below one; it then logs
`scorm courses off` with the reason and runs without them. It can only compare with what is set, so
set `LMS_PUBLIC_URL` too.

A host name for each package does not keep their cookies apart: one can set cookies that all of
them receive, and enough of those make every package fail to load until they are cleared. Only the
[Public Suffix List](https://publicsuffix.org/) stops that, once your content domain is on it.
Until then, a package should not keep anything private in a cookie. The LMS itself uses none here.

One attempt may keep 10 MB of data, in SCORM and in cmi5 (its documents). Courses rarely need 1 MB, but SCORM lets them keep far more,
and all of it is read and written again at every save. Set `SCORM_MAX_DATA_MB` (1 to 100) to change
that. A course that goes over it gets SCORM's own error for a failed save, and the learner sees a
notice; what was saved before stays, and saving goes on once the data fits again.

A cmi5 attempt may keep as much again in statements, and at most 10,000 of them. The LMS refuses a
request that would go over that, with a 413 and a `too-many-kept` line in the API's log. Only the
statements that cmi5 needs, such as completed, passed and failed, always have room when a course
sends them without others, so a learner can still finish.

Packages are stored unpacked in the S3 bucket under `scorm/` and `cmi5/`. An upload is written to the API's
temporary folder first, so that needs 512 MB of room for each upload at one time. The bucket needs room
too: see [free disk space](#free-disk-space) for Compose, and [Render](#render) for its disk. A launch's
address holds a secret that works for 12 hours. The API leaves it out of its logs and traces; a
proxy's own access log should leave out paths that start with `/s/` or `/cmi5/` on the content
host, with their query.

The content host also answers cmi5 content at `/xapi/`. The proxy must pass on the `Authorization`,
`X-Experience-API-Version`, `If-Match` and `If-None-Match` headers, and leave `OPTIONS` requests to
the API. This is not a general learning record store: it takes only what a launched cmi5 course
says about its own learner.

## Learning tools (LTI)

A course can open an outside tool, such as an AI coach, over LTI 1.3. This is off until
`LMS_PUBLIC_URL` and `LTI_KEY_ENCRYPTION_KEY` are both set on the API. Until then the API logs
`LTI is off:` with the reason at start, and everything else works. [How it works](architecture/lti.md).

| Variable on the API               | What it is                                                                                       | Default                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------ |
| `LMS_PUBLIC_URL`                  | Public address under which `/lti` reaches the API: `https`, unless it is this machine            | None                           |
| `LTI_KEY_ENCRYPTION_KEY`          | 32 random bytes in base64. A secret: it encrypts the LMS's signing keys                          | None                           |
| `LTI_KEY_ENCRYPTION_KEY_PREVIOUS` | The key before, only while [changing it](#change-the-lti-key). A secret                          | None                           |
| `LTI_FRAME_ANCESTORS`             | Web app's origin, such as `https://learn.example.org`. More than one are separated by commas     | The origin of `LMS_PUBLIC_URL` |
| `CONTEXT_INSTALL_MODE`            | `connected` lets names, emails and roles reach a tool whose admin allows each. Otherwise none do | `internal-only`                |

1. Send `/lti` and everything under it to the API at the address you choose. That can be the web
   app's own address, with those paths sent to the API, or an address of the API's own.
   Tools fetch keys and send scores there, so it must be reachable from where they run.
2. Set `LMS_PUBLIC_URL` to that address, without `/lti`. Choose it once: tools know the LMS by it,
   so after a change every tool must be set up again.
3. If the web app has another address, set `LTI_FRAME_ANCESTORS` to the web app's.
4. Make a key and keep it where you keep the database password:

   ```sh
   openssl rand -base64 32
   ```

5. Restart the API. With Compose, use [the command below](#restart-the-api-with-compose). The
   `LTI is off` line is gone from its log.

| Platform                  | Where the settings go                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Compose                   | The root `.env`. Compose passes them to `api`                                                              |
| Coolify, Dokploy          | Add them to `api` in the file you pasted                                                                   |
| Helm                      | `config`, and the two keys in the API Secret. See [the chart](../deploy/helm/README.md#learning-tools-lti) |
| Render, Railway, CapRover | The environment of `api`                                                                                   |

### Restart the API with Compose

`docker compose restart` keeps the settings the container was made with. This makes a new container
with what `.env` says now:

```sh
docker compose --env-file .env -f deploy/compose/docker-compose.yml up -d --no-deps api
```

### Change the LTI key

With Compose, "restart" below means [that same command](#restart-the-api-with-compose). A plain
`docker compose restart` would seal the new signing key with the old encryption key, and LTI would
stop once the old one is gone.

1. Move the value of `LTI_KEY_ENCRYPTION_KEY` to `LTI_KEY_ENCRYPTION_KEY_PREVIOUS`, put a new one
   in its place and restart the API.
2. As an IT admin, call `POST /admin/lti/keys/rotate`.
3. Ten minutes later the new signing key is in use. Empty `LTI_KEY_ENCRYPTION_KEY_PREVIOUS` and
   restart the API.

## AI assistants (MCP)

Learners can ask Claude or ChatGPT about their own courses. The assistant can only read, and only
what the learner who signed in and agreed can see: their profile, skills, courses and progress.
That data goes to the assistant's provider, so this is off until you turn it on. Leave it off
where data must not leave your network. [How it works](architecture/mcp-server.md).

1. **Turn it on for the server.** Set these on the API:

   | Variable              | What it is                                                                                | Default |
   | --------------------- | ----------------------------------------------------------------------------------------- | ------- |
   | `MCP_ENABLED`         | Only `true` turns it on                                                                   | `false` |
   | `MCP_RESOURCE_URL`    | The LMS's public `https` address with `/mcp`, such as `https://learn.example.org/mcp`     | None    |
   | `OIDC_ISSUER`         | The public address of sign-in, such as `https://id.example.org/realms/lms`                | None    |
   | `MCP_ALLOWED_ORIGINS` | Only for browser pages of your own that call `/mcp`. Claude and ChatGPT need nothing here | None    |

   With Compose, put the `MCP_` settings in the root `.env` and
   [restart the API](#restart-the-api-with-compose). `OIDC_ISSUER` comes from `KC_HOSTNAME` there,
   which [HTTPS on one server](#https-on-one-server) already sets.
   With Helm, see [the chart](../deploy/helm/README.md#ai-assistants-mcp).

2. **Send two addresses to the API:** `/mcp` and `/.well-known/oauth-protected-resource/mcp`, on the
   host in `MCP_RESOURCE_URL`. [HTTPS on one server](#https-on-one-server) already does this. The
   assistant's provider must reach both, and sign-in, from the internet.

   Then check. The first answers 401, the second names your `/mcp` address:

   ```sh
   curl -i -X POST https://learn.example.org/mcp
   curl https://learn.example.org/.well-known/oauth-protected-resource/mcp
   ```

   **To save people typing a client ID,** send the API two more addresses. HTTPS on one server does
   this too:

   - `/mcp/register`, on the same host.
   - `/.well-known/oauth-authorization-server/realms/lms`, on the sign-in host. If your realm isn't
     `lms`, end it with your realm's path. Send only this one there, and leave the rest to Keycloak.

   Without them, everything still works and people type the client ID.

3. **Register each assistant with Keycloak, once.** Without this, "Connect" fails for everyone.
   The commands are in [Connect Claude](connect-claude.md) and [Connect ChatGPT](connect-chatgpt.md),
   along with what to enter in the assistant. With the two extra addresses in step 2, the URL is
   enough. Otherwise a new connector needs the client ID, `lms-claude` or `lms-chatgpt`: with the
   URL alone it tries to register itself, which Keycloak refuses.
4. **Choose what your organisation allows.** An admin opens **Settings → MCP** in the LMS. Once the
   server allows MCP, **Organisation access**, **ChatGPT** and **Claude** all start on. Switch off
   what you don't want. The page also shows the address to enter in the assistant.

After that each learner connects and agrees on their own. They find the address, the client ID
and the steps under **MCP connections** in their settings.

If the settings don't fit, the API still starts with `/mcp` off and logs which one is wrong.

## Email (invites)

The API sends invites through an SMTP server you choose. Keycloak can use the same server for
[forgotten passwords](#forgotten-passwords). Both kinds of email are off until you set them up.

An invite gives a person their place in the LMS. It makes their sign-in account too only when
[that is set up](#accounts-made-by-an-invite). Otherwise, unless your organisation's own sign-in
(school or company) already knows them, an administrator of the bundled sign-in server
[creates their account first](#accounts-for-other-people), with the same email address and without
the `lms-admin` role, which is only for people who get an admin or auditor role in the LMS.

| Variable on the API | What it is                                                                     | Default                          | Example                                 |
| ------------------- | ------------------------------------------------------------------------------ | -------------------------------- | --------------------------------------- |
| `SMTP_HOST`         | Mail server's host name or IP address, without a scheme, port or path          | None                             | `smtp.example.org`                      |
| `SMTP_PORT`         | Mail server's port                                                             | None                             | `587`                                   |
| `MAIL_FROM`         | [Sender](#sender-address) of every email: an address, or a name with one       | None                             | `Example School <no-reply@example.org>` |
| `SMTP_USER`         | Login name. Leave it and the password out for a server with no login           | None                             | `lms-mailer`                            |
| `SMTP_PASSWORD`     | Password for that login. [Keep it in a secret](#keep-the-password-in-a-secret) | None                             | `<mail password>`                       |
| `SMTP_SECURE`       | `true` or `false`. See [encryption](#encryption)                               | `true` on port 465, else `false` | `false`                                 |
| `LMS_WEB_URL`       | Web app's public address. Every invite link starts with it                     | None                             | `https://learn.example.org`             |

The API reads these once, at start, so restart it after a change. An empty value counts as not
set.

- **None of the first six set.** Email is off. Inviting still works: the admin gets a link to copy
  for each invite and passes it on by hand.
- **`SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM` and `LMS_WEB_URL` set.** Invites are emailed. Add
  `SMTP_USER` and `SMTP_PASSWORD` when the server needs a login.
- **Anything in between.** The API stops at start and names what is missing, for example
  `Mail is half set up: SMTP_PORT, MAIL_FROM missing.` It also stops for `SMTP_USER` without
  `SMTP_PASSWORD` or the other way round, for email settings without `LMS_WEB_URL`, and for a
  value of the wrong shape, such as a port that is not a number. The message names the setting
  and never repeats its value.

The API needs the web address even while email is off. The one-click installs supply it for you.
Elsewhere, set `LMS_WEB_URL` on the API. Without a web address the API makes no invite: inviting
and sending an invite again answer that the web address is not set, and at start the API logs
`invites are off: LMS_WEB_URL is not set on the API`. Only an API started with
`NODE_ENV=development` or `test` uses `http://localhost:3000` instead.

| Platform                  | Where the settings go                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| Compose                   | The root `.env`. Compose passes them to `api` and `keycloak`                                          |
| Coolify, Dokploy          | The project's environment variables. The one-click file passes them to `api` and `auth`               |
| Helm                      | `config`, and the password in the API Secret. See [the chart](../deploy/helm/README.md#email-invites) |
| Render, Railway, CapRover | The environment of `api`. For [forgotten passwords](#forgotten-passwords), set them on `auth` too     |

### Encryption

- **Port 465.** The connection uses TLS from the first byte.
- **Any other port**, such as 587. The connection starts unencrypted and must switch to TLS
  (STARTTLS) before anything is sent, with or without a login: neither a password nor an invite
  link crosses a network unencrypted. A server that does not offer STARTTLS gets no email, and the
  invite shows as failed.
- **A mail server on the same machine** (`localhost`, a name ending in `.localhost`, `127.0.0.0/8`
  or `::1`) is the one exception: without a login, the API sends to it unencrypted. A mail catcher
  reached by a service name, as in Compose, is not this machine: it must offer STARTTLS, or be
  addressed as `localhost`.
- **`SMTP_SECURE`** overrides the port: `true` for TLS from the first byte on another port,
  `false` for STARTTLS on 465. Most servers need neither.

The server's certificate must be valid for `SMTP_HOST` and come from an authority the API image
trusts. No setting turns that check off.

### Keep the password in a secret

`SMTP_PASSWORD` opens your mail server. Keep it where the install keeps its other secrets, never
in a file that is committed or shared.

- **Compose.** In the root `.env`, next to `POSTGRES_PASSWORD`. Git ignores that file. Let only
  the account that runs Compose read it, with `chmod 600 .env`. Put a password that holds `$` or
  `#` in single quotes.
- **Helm.** In the API Secret. The chart refuses it under `config`, which becomes a ConfigMap,
  not a Secret.
- **Render, Railway and CapRover.** As a secret value on `api`, and on `auth` for
  [forgotten passwords](#forgotten-passwords).
- **Coolify and Dokploy.** In the project's environment variables. Keep it out of the Compose file.

The API's log lines about invites hold ids only: no password, address or link.

### Test it

1. Start the API with the settings and check that it stays up. It does not connect to the mail
   server at start, so a wrong host or password shows only when the first email goes out.
2. As an admin, invite an address of your own that is not in the LMS yet.
3. Open the email. It says what the person joins as, and has one button and the
   same link under **Open this link**. The link works for 7 days.
4. Follow the link and sign in with that address. This needs its sign-in account, as said at the
   top of this section.

After 7 days the link stops opening, and that is all that ends: the invited person can still sign
in with that address and gets the role the invite gave. Only cancelling the invite takes that away.

When an email cannot be sent, the invite is still made. The admin sees that the email failed for
that address, gets the link to copy and can send the invite again. The API log has an
`invite mail failed` line with a `reason`. A number after the code, as in `EAUTH 535`, is the mail
server's own answer.

| Reason starts with                            | What to check                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| `EDNS`, `ESOCKET`, `ECONNECTION`, `ETIMEDOUT` | `SMTP_HOST`, `SMTP_PORT` and the network between the API and the server              |
| `ETLS`                                        | The [encryption](#encryption) settings and the server's certificate                  |
| `EAUTH`                                       | `SMTP_USER` and `SMTP_PASSWORD`                                                      |
| `EENVELOPE`                                   | The server refused the sender or the recipient. Check `MAIL_FROM`                    |
| `DEADLINE`                                    | The mail server did not finish within 10 seconds                                     |
| `SKIPPED`                                     | Not tried: an earlier email of the same request did not get through, or time ran out |

To try it without sending real email, run an SMTP catcher: a test server that takes email and
shows it instead of delivering it. Most take unencrypted connections with no login, and the API
sends that way only to its own machine (see [encryption](#encryption)). So run the catcher on the
machine the API runs on, address it as `localhost`, and leave `SMTP_USER` and `SMTP_PASSWORD`
unset.

```dotenv
SMTP_HOST=localhost
SMTP_PORT=1025
MAIL_FROM=no-reply@example.org
```

On Compose, `localhost` inside `api` is the container itself, and a catcher reached by its service
name is another machine: it gets no email unless it offers STARTTLS with a certificate the API
trusts. To use a plain catcher there, let it share the network of `api` (`network_mode: service:api`
on the catcher), which makes it `localhost` for the API.

### Sender address

Set `MAIL_FROM` to an address on a domain your mail server may send for. A name in front is
optional, as in `Example School <no-reply@example.org>`; in `.env`, put that form in double
quotes. SPF and DKIM records for the domain are yours to set up with your mail and DNS providers.
Without them, invites often land in spam.

## Sign in with an emailed code

People enter their email address, get a 6-digit code by email and sign in with it. The password stays
one click away. This is off by default.

1. Set up the [mail server on Keycloak](#turn-it-on), as for forgotten passwords.
2. Set `LMS_EMAIL_CODE=true` on Keycloak. On Compose, also set
   `KEYCLOAK_IMAGE=ghcr.io/profjim-inc/open-lms-keycloak:main`, because this needs a small add-on that
   Keycloak's own image does not have. Render and Railway use our image already.
3. Restart Keycloak. The sign-in page then says **Send code** within a minute.

With Helm you run Keycloak yourself: use our image, or build the add-on with
`deploy/keycloak/email-code/build.sh` and put it in Keycloak's `providers` folder as
`lms-email-code.jar`.

- **The code** works once, for 10 minutes, in the browser that asked for it. After five wrong tries the
  person needs a new one. A wrong code counts as a wrong password for Keycloak's brute-force
  protection.
- **At most five codes** go to one person in half an hour.
- **Admins get a code only once their second step is set up,** and then still enter it. The first time
  they sign in with their password. Otherwise anyone who reads the mailbox could set up that step and
  be the admin. "Forgot password?" has the [same rule](#who-can-use-it).
- **Only accounts with a password here** get a code. People who sign in through a directory, a school,
  a company or Google do not: closing the account there must be enough.
- **Keycloak's own administrators** always use their password.
- **The page never says** whether an address has an account. If a person gets no email, look for
  `The sign-in code for user` in Keycloak's log.

Whoever can read a person's email can sign in as them, as with **Forgot password?**. Keep two-step
sign-in on for admins.

The add-on uses parts of Keycloak that can change between versions, so build it again for each
Keycloak version. Our image does that. To turn it off, remove the setting and restart Keycloak.

## Forgotten passwords

With a mail server set, the sign-in page has a **Forgot password?** link. The person enters their
email address, opens the link in the email and creates a new password. Keycloak does all of this,
so the mail settings go on Keycloak too. Without them there is no such link, and an administrator
resets passwords in the [Keycloak console](#create-the-account-by-hand).

### Turn it on

Give Keycloak the [same mail settings as the API](#email-invites). `SMTP_HOST`,
`SMTP_PORT` and `MAIL_FROM` turn the reset on. With only some of these three it stays off.

| Platform                  | Where the settings go                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Compose                   | The root `.env`. Compose passes them to `api` and `keycloak`                                                                      |
| Coolify, Dokploy          | The project's environment variables. The [one-click file](../deploy/one-click/docker-compose.yml) passes them to `api` and `auth` |
| Helm                      | Your own Keycloak: the chart does not run it. See [the chart's guide](../deploy/helm/README.md#forgotten-passwords)               |
| Render, Railway, CapRover | The environment of `auth` as well as `api`. Add `SMTP_PASSWORD` as a secret value                                                 |

1. Restart Keycloak with the new settings. On Compose, run the
   [start command](../README.md#run-it-on-one-server-development-setup) again. On Coolify and Dokploy,
   redeploy the Compose project. On Render, Railway and CapRover, redeploy `auth`.
   Wait for `LMS password reset turned on.` in the Keycloak log. Keycloak adds the steps one by
   one. The first start takes a minute or more, longer on a small server. People can sign in
   meanwhile. Later starts take seconds.
2. Open the sign-in page, select **Forgot password?** and enter your own address.
3. Open the link in the email and create a new password.

A setting that does not fit is named in the log, without its value, and nothing changes. The
connection to the mail server is [encrypted](#encryption) as for invites, and Keycloak has to trust
the server's certificate.

This needs the administrator Keycloak was started with. If you
[replaced it](#replace-the-temporary-administrator), the new one needs `manage-realm` on the
`lms-realm` client.

**Turning the reset on replaces a mail server or email theme that you set by hand in the realm,**
even if the reset was off. Each later start sets them again, so change the mail server in these
settings and not in the console.

The page and its messages come with the `open-lms` login theme. On an older realm, open **Realm
settings → Themes** and check that **Login theme** is `open-lms`. With another theme, add the
messages `resetOtherSignInMessage` and `resetAdminWithoutCodeMessage` to it.

### Who can use it

The link in the email works once, for 30 minutes. The page gives the same answer whether or not an address has
an account, so it tells nobody who is on the list. A person learns that they cannot reset their
password here only after they open the link.

Keycloak sends one account at most one such email every 30 seconds, and says nothing when it skips
one. It does not limit how many different addresses one visitor enters. If your sign-in page is open
to the internet, limit requests to `/realms/lms/login-actions/reset-credentials` at your proxy.

| Person                                                   | What happens                                                |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| Signs in with a password                                 | Creates a new one                                           |
| Has set up a one-time code                               | Enters a code first. The reset never removes or replaces it |
| Is an admin without a one-time code                      | [Refused](#admins-without-a-one-time-code)                  |
| Signs in through a school, company or LDAP directory     | Refused. They change their password there                   |
| Has a password here and is linked to a school or company | Creates a new one here. The link stays as it is             |
| Was invited and has no password yet                      | Refused. They use the link in their invite                  |

If a one-time code was lost too, see [recover a lost authenticator](#recover-a-lost-authenticator).

**The new password** has at least 8 characters. Turning the reset on adds that rule only to a realm
with no password policy, and a policy of your own stays as it is. The rule holds for every password
created from then on. Existing passwords keep working.

### Admins without a one-time code

Someone with the `lms-admin` role who has not set up a code is refused. Otherwise anyone who can
read their email could take over an admin account. **With
[the one-time code off](#turn-it-off-for-admins), new admins don't get that role,** so nothing refuses
them and that risk is real.

Another person resets it:

1. Check who is asking, by phone or in person.
2. In the [Keycloak console](#create-the-account-by-hand), open **Users**, select the person and
   choose **Credentials → Reset password**. Leave **Temporary** on.
3. Give them the password by phone or in person. At the next sign-in they create their own and set
   up a one-time code.

**If you are the only admin,** do the same for yourself. The Keycloak administrator from the install
is a separate account, so it still works when your LMS account does not. If you have lost that
password too, [Keycloak's admin recovery](https://www.keycloak.org/server/bootstrap-admin-recovery)
makes a new administrator. It needs access to the server. Set up your code right after you sign in,
so that next time the link is enough.

### A reset you set up by hand

If you had already turned on **Forgot password** in Keycloak yourself, it is left as it is, with your
own mail server, link time and steps. The log says
`LMS password reset left alone: it was set up by hand.` To use the one described here:

1. In the `lms` realm, turn off **Forgot password** under **Realm settings → Login**.
2. Restart Keycloak with the mail settings, and wait for `LMS password reset turned on.`

This replaces the realm's own mail server and email theme. A flow you made yourself stays in the
list under **Authentication**, but is no longer used.

### Turn it off

In the [Keycloak console](#create-the-account-by-hand), turn off **Forgot password** under **Realm
settings → Login** in the `lms` realm. It works at once and stays off through restarts and upgrades:
each start says `LMS password reset left alone: an administrator turned it off.` Invite emails go
on. To get the reset back, turn it on in the same place. If the mail settings changed in the
meantime, restart Keycloak after that.

Taking the mail settings away from Keycloak and restarting it turns the reset off as well. The log
says `LMS password reset turned off.`, and it comes back with the settings. This way needs the
Keycloak administrator. On Compose, Coolify and Dokploy, removing the shared settings also stops
invite emails.

Either way the link leaves the sign-in page, and links already sent stop working. The password rule
stays.

## Encryption keys

An install has two keys of its own, apart from its passwords. Each is needed only for what it
protects, and each is made with `openssl rand -base64 32`. Use a different value for each.

| Variable on the API      | What it encrypts in the database               | Needed for                                                    |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------- |
| `LTI_KEY_ENCRYPTION_KEY` | The keys the LMS signs LTI launches with       | [Learning tools](#learning-tools-lti)                         |
| `CONNECTOR_SECRETS_KEY`  | The keys saved for AI providers and connectors | [An AI provider](ai-provider.md), [connectors](connectors.md) |

A new install on Render, Railway, CapRover, Coolify or Dokploy makes `CONNECTOR_SECRETS_KEY` itself.
Read it in the environment variables of `api`. On Coolify and Dokploy it is
`SERVICE_REALBASE64_INSTALLKEY` in the project's environment variables.

**Back up both, apart from the database.** A database backup holds only what they encrypted. If
one is lost, what it encrypted cannot be opened again.

## Install time

The [smoke test](../scripts/smoke.sh) times a disposable Compose stack from before image
pulls and builds through the [web sign-out check](../scripts/__tests__/web-sign-in-test.py).
The default `INSTALL_BUDGET_SECONDS` is 900. It checks migrations, sample data, storage
reachability, discovery and a temporary password-grant client's `GET /admin/scim/tokens`
response (HTTP 200). It also exercises web sign-in, authenticator setup and renewal over HTTP.

The [smoke override](../deploy/compose/smoke.yml) disables the API's second-factor check.
The separate [admin OTP workflow](../.github/workflows/admin-otp.yml) tests enforcement,
including HTTP 403 after enrolment and 200 with a fresh code.

## Two-step sign-in for admins

- **School accounts** must [enrol and verify the device before role assignment](sign-in-saml.md#two-step-sign-in-after-saml).
  End all sessions immediately after assignment and recheck the devices.
- **Local accounts** get `lms-admin` in the same step: when you create the account for an
  admin in `lms`, open its **Role mapping → Assign role** and assign `lms-admin` right away.
  For an account that already exists, open it under **Users** and do the same. Then have the
  person [enrol an authenticator](#enrol-an-authenticator). With
  [accounts made by an invite](#accounts-made-by-an-invite) set up, giving the LMS role does this for a
  local account that exists, and Keycloak has the person set up a code at their next sign-in.

Apply this to each LMS `admin`, `it_admin` and `auditor`. With `REQUIRE_ADMIN_MFA=true`, the API
withholds these roles until the access token lists `otp` in `amr` (authentication
methods used). Other roles still work. Unless
[accounts made by an invite](#accounts-made-by-an-invite) is set up, giving someone the role in the LMS
does not assign `lms-admin`, so a Keycloak administrator has to. With it set up, that is left only
for a school account, or when the page that gave the role says so: Keycloak did not answer in
time, or the person has no account yet. The API then logs `sign-in code left to do by hand` with the
person's ID and the reason. Removing the LMS role never removes `lms-admin`, and a role that comes
from a directory sync or a sign-in group never assigns it. Until it is assigned, `GET /me` answers
with `adminNeedsCode` (`local`, or `school` after a school sign-in). If no other role
opens the admin area, it tells them their role needs a one-time code and to ask
whoever runs sign-in. A code they set up themselves without `lms-admin` does not count.
The check is on unless `REQUIRE_ADMIN_MFA` is `false`. Only with `NODE_ENV=development` or `test` is it
off when the setting is missing or empty.

The same goes for an `admin` or `auditor` role given by a CSV file. With
[accounts made by an invite](#accounts-made-by-an-invite) set up, the import assigns `lms-admin` to the
local accounts it finds once the people are saved. It takes seven seconds at most, and its answer
says who is left to do by hand. Without it, assign the role yourself.

### Turn it off for admins

**We recommend keeping it on.** Without it, once [Forgot password?](#forgotten-passwords) is on,
whoever can read an admin's email can reset their password and open the admin pages. For an admin who
signs in through a school or company, whoever controls that sign-in can do the same. Admins can read
and change everyone's records.

To turn it off, set `REQUIRE_ADMIN_MFA` to `false`, best before the first sign-in. It is read at start,
so restart after a change. Any other value counts as on, so a typing mistake does not turn it off.

- **Compose:** set it in the root `.env`.
- **Helm:** set `config.REQUIRE_ADMIN_MFA: 'false'`.
- **Render, Railway and CapRover:** set it on `api` and on `auth`, then redeploy both. On Railway `auth`
  takes it from `api`. `auth` needs it because it makes the first admin's account.
- **Coolify and Dokploy:** set it once in the project's environment variables. The file passes it to
  both services.
- **`create-first-admin.sh` in the Keycloak container:** put `REQUIRE_ADMIN_MFA=false` in front of it.

**Never set `false` on `auth` alone.** The API still asks for a code then, but Keycloak never has the
first admin set one up, so they cannot open the admin pages.

From then on the LMS and these scripts no longer give `lms-admin` to new admins. **Admins you have
already** are still asked by Keycloak: take that role off them under **Role mapping**. Someone who set
up an authenticator is asked until it is removed under **Credentials**.

**To turn it on again,** first assign `lms-admin` to every admin and have them enrol, as above, starting
with your own account. An admin without it cannot open the admin pages once it is on.

### Enrol an authenticator

1. Sign in at `<Keycloak URL>/realms/lms/account/`. If there is no setup prompt, choose
   **Account security → Signing in → Set up Authenticator application**.
2. Scan the private QR code in an app that supports time-based codes (TOTP, SHA1, six
   digits, 30 seconds).
3. Enter the code to save the device. A code still works for 30 seconds after it changes.
4. Sign out. For a school account, complete the [device and role checks](sign-in-saml.md#two-step-sign-in-after-saml)
   before signing back in.
5. Sign in to the LMS with a fresh code and verify the expected admin role.

A local account that opens the LMS admin area while still signed in from the setup is sent
through sign-in once, and Keycloak asks for a code without the password. If Keycloak asks for
no code, because `lms-admin` is not assigned, the admin area says so and sends nobody again.
A school account is never sent: its device is checked first.

### Recover a lost authenticator

1. Have another Keycloak administrator verify the person's identity through a trusted channel.
2. In **Users**, select the person. For a school account, remove `lms-admin` first.
3. End all their sessions under **Sessions**.
4. Remove the lost device under **Credentials**.
5. [Enrol the replacement](#enrol-an-authenticator). Previously issued tokens can remain
   valid until they expire.

## Sign-in settings

Set `OIDC_ISSUER` and `OIDC_AUDIENCE=lms-web` on the API. The issuer must match the
token's `iss` exactly. `OIDC_JWKS_URL` points to the public signing keys (JWKS). Leave
it empty to find the key URL through the issuer on first use. The `sign-in issuer found`
log appears before key retrieval.

### Optional issuer discovery at startup

Use only on a trusted private network where you can set the API environment directly.
The web app still needs its explicit issuer. Clear `OIDC_ISSUER` on the API and set,
for example, these values on a network with a service named `keycloak`.

```dotenv
OIDC_JWKS_URL=http://keycloak:8080/realms/lms/protocol/openid-connect/certs
OIDC_AUDIENCE=lms-web
```

Compose sets the API issuer from `KC_HOSTNAME` and fixes the audience and key URL.
Changing these three API variables requires a Compose service override. Helm requires
`config.OIDC_ISSUER` and rejects `config.OIDC_REALM`. Only key discovery is optional there.

The API reads `.well-known/openid-configuration` at the private realm URL. For a custom
key path the realm defaults to `/realms/lms`. Override its name with `OIDC_REALM`.
[Allowed hosts](../apps/api/src/config.ts) include single-label names, `.internal`,
`.svc.cluster.local`, loopback and private IPs. The API refuses redirects. The reported
issuer must use HTTPS except on loopback and match the realm path, including any prefix.

Discovery retries with delays from one to 30 seconds. Sign-in routes return 503 until
the issuer is known. The API keeps that issuer until restart. The
[MCP endpoint](architecture/mcp-server.md) requires an explicit issuer even with
`MCP_ENABLED=true`. Otherwise `/mcp` stays off and `/ready` reports `"mcp":false`.

## Session length

Keycloak imports these defaults from [the realm](../deploy/keycloak/lms-realm.json) on first
start. Use whole seconds up to 2147483647. Each idle timeout must be at least **300** seconds
and no longer than its matching maximum. Each maximum must be at least **900** seconds.
Access tokens must last **60–3600** seconds and fit within **both** the SSO and Remember Me
idle timeouts, even when Remember Me is off.

| Keycloak setting      | Default       | Environment variable           | What it controls                                       |
| --------------------- | ------------- | ------------------------------ | ------------------------------------------------------ |
| SSO session idle      | 1800 (30 min) | `LMS_SSO_IDLE_SECONDS`         | Time since the last authentication or token refresh    |
| SSO session max       | 36000 (10 h)  | `LMS_SSO_MAX_SECONDS`          | Total sign-in time, even with regular activity         |
| Remember Me idle      | 1800 (30 min) | `LMS_REMEMBER_ME_IDLE_SECONDS` | Inactivity limit when the user selects Remember Me     |
| Remember Me max       | 36000 (10 h)  | `LMS_REMEMBER_ME_MAX_SECONDS`  | Total sign-in time with Remember Me                    |
| Access token lifespan | 300 (5 min)   | `LMS_ACCESS_TOKEN_SECONDS`     | Lifetime of a newly issued access token                |
| Offline session idle  | 1800 (30 min) | `LMS_OFFLINE_IDLE_SECONDS`     | Time an offline token can go unused before revocation  |
| Offline session max   | 36000 (10 h)  | `LMS_OFFLINE_MAX_SECONDS`      | Hard limit even if the offline token is used regularly |

Remember Me is off by default. Refreshing a token resets the idle timer. The API can
accept a previously issued token until it expires, plus five seconds of clock tolerance.
The `lms-web` client has no `offline_access` scope.

### Apply changes

[The session script](../deploy/keycloak/apply-session-length.sh) updates all seven settings
and enables the offline maximum. Include every override you want to keep. Unset values
use the defaults above.

- **Compose** reads the root `.env` when creating `keycloak`. [Upgrade older installs](upgrade.md)
  first. Rerun the [start command](../README.md#run-it-on-one-server-development-setup) after edits.
- **Render, Railway and CapRover** use the settings on `auth`. Redeploy after editing them.
- **Helm** uses external Keycloak. After editing `keycloakSession`, [run `helm upgrade`](../deploy/helm/README.md#upgrade-and-migrate)
  **before** `helm get notes open-lms -n lms`. Run the command in the new notes from
  the repository root with `kcadm.sh` on `PATH`. Export `KEYCLOAK_URL` (server URL)
  and `KEYCLOAK_ADMIN_USER` (master administrator) first.

On the bundled image or Compose, any session variable triggers an update at each start.
Compose and Render supply all seven. Look for `LMS session lengths applied.` in the logs.
A failed update leaves Keycloak running. Check the values and administrator credentials.

#### Replace the temporary administrator

1. In `master`, create a permanent administrator with the `admin` role.
2. Confirm you can sign in with the new account before retiring the temporary one.
3. For automatic updates, create a dedicated `master` user with a permanent password
   and no pending required actions.
4. On the `lms-realm` client, grant `manage-realm` for session settings and
   [forgotten passwords](#forgotten-passwords). Also grant
   `manage-clients` for automatic `lms-web` redirects, or [maintain redirects manually](#web-sign-in).
   For [accounts made by an invite](#accounts-made-by-an-invite), grant `manage-clients` and
   `manage-users`.
5. Configure the update account. Changing an environment variable does not reset a password.
   - On `auth`, replace `KC_BOOTSTRAP_ADMIN_USERNAME` and `KC_BOOTSTRAP_ADMIN_PASSWORD`.
   - On Compose, set `KEYCLOAK_ADMIN_PASSWORD` in `.env`. The username is fixed to `admin`.
     Override `KC_BOOTSTRAP_ADMIN_USERNAME` under `services.keycloak.environment` in your
     Compose file if the name changes.
6. Redeploy Keycloak with the new credentials stored as secrets.
7. Verify the update logs before deleting the temporary user.

To retry only the session update, run `bash /opt/keycloak/bin/apply-session-length.sh`
in `auth` with `KEYCLOAK_ADMIN_USER` set. On Compose, replace `admin` below with your
administrator's username. Enter the password when prompted.

```sh
docker compose --env-file .env -f deploy/compose/docker-compose.yml \
  exec -e KEYCLOAK_ADMIN_USER=admin keycloak bash /opt/keycloak/bin/apply-session-length.sh
```

### Upgrade an existing realm

Startup imports [lms-realm.json](../deploy/keycloak/lms-realm.json) only for a new realm.
The session script does not install sign-in flows, and the
[password reset](#forgotten-passwords) installs only its own. Before upgrading the API, open the
`lms` realm in the [Keycloak console](#create-the-account-by-hand) and check the following.

1. Create the `lms-admin` realm role if missing. Check that `lms-web` is a public client
   with Standard flow on, implicit flow and direct grants off, PKCE `S256` and the
   [correct web addresses](#web-sign-in).
2. Under **Authentication**, set the OTP policy to TOTP, SHA1, six digits and 30 seconds.
   Set **Look around window** to 1, so a code that has just changed is still accepted.
   Enable **Configure OTP** under **Required actions** with **Default action** off.
3. Under **Authentication → Flows**, create or update the top-level basic flow **LMS browser**.
   The other four rows are basic subflows. Add each row's steps from left to right.

   | Flow                  | Steps in order                                                           |
   | --------------------- | ------------------------------------------------------------------------ |
   | **LMS browser**       | **LMS identify** required, **LMS admin OTP** conditional                 |
   | **LMS identify**      | Cookie, Identity Provider Redirector, **LMS forms**, all alternative     |
   | **LMS forms**         | Username Password Form required, **LMS voluntary OTP** conditional       |
   | **LMS voluntary OTP** | User Role (`lms-admin` negated), User Configured, OTP Form, all required |
   | **LMS admin OTP**     | User Role (`lms-admin`), OTP Form, both required                         |

4. On the **LMS admin OTP** form, configure **LMS OTP evidence** with reference `otp`
   and maximum age `36000` seconds. Leave the voluntary form without a reference.
5. Bind **Browser** to **LMS browser**.
6. Under **Clients → lms-web → Client scopes**, add the **Authentication methods** mapper
   (`oidc-amr-mapper`) to the dedicated scope with **Add to access token** on.
7. Remove `offline_access` from the client's assigned scopes. Revoke old grants under
   **Users → select user → Consents**.
8. Enable **Save events** and **Include representation** under **Realm settings → Events →
   Admin events settings**.
9. [Apply the session limits](#apply-changes). Replace the old offline idle value `604800`
   with `1800` before using the ten-hour maximum. Check **Offline Session Max Limited**
   under **Realm settings → Sessions**.
10. For school sign-in, [install the separate LMS after SSO flow](sign-in-saml.md#add-the-flow-to-an-existing-realm).
11. [Set up two-step sign-in](#two-step-sign-in-for-admins) for each existing admin.
12. End existing admin sessions under **Users → select user → Sessions**.
13. Verify a fresh admin sign-in with a new code before restricting the console again.

To add a Google, Microsoft Entra or Okta button, follow [the short guide](sign-in-providers.md).
To connect a directory, see [LDAP or Active Directory](sign-in-ldap.md),
[SAML](sign-in-saml.md) and [group-to-role mappings](group-role-mappings.md).
