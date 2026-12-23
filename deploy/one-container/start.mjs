import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

function derive(key, purpose) {
  if (!key || key.trim().length < 32)
    throw new Error('APP_SECRET needs at least 32 random characters');
  return createHmac('sha256', key).update(purpose).digest('hex');
}

// A button with no way to make a secret leaves it out. The host's random database password then
// stands in, so a changed one changes every secret made from it.
function appSecret(env) {
  if (env.APP_SECRET) return env.APP_SECRET;
  const password = database(env).keycloak.KCRAW_DB_PASSWORD;
  return password.length < 20
    ? undefined
    : createHmac('sha256', password).update('app-secret').digest('hex');
}

function publicOrigin(env) {
  const domain =
    env.KOYEB_PUBLIC_DOMAIN ||
    env.HEROKU_APP_DEFAULT_DOMAIN_NAME ||
    (env.FLY_APP_NAME && `${env.FLY_APP_NAME}.fly.dev`);
  const url = env.PUBLIC_URL || (domain && `https://${domain}`);
  if (
    !url ||
    !/^https:\/\/[a-z0-9.-]+\/?$/i.test(url) ||
    !URL.canParse(url) ||
    new URL(url).hostname
      .split('.')
      .some((label) => !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  ) {
    throw new Error('PUBLIC_URL must look like https://learn.example.org');
  }
  return new URL(url);
}

function database(env) {
  try {
    const db = new URL(env.DATABASE_URL);
    if (
      !/^postgres(ql)?:$/.test(db.protocol) ||
      !db.username ||
      !db.password ||
      !db.hostname ||
      !/^\/[^/]+$/.test(db.pathname) ||
      db.hash ||
      /%00/.test(db.href)
    )
      throw new Error();
    const options = db.searchParams;
    if (env.PGSSLMODE && !options.has('sslmode')) options.set('sslmode', env.PGSSLMODE);
    const mode = options.get('sslmode');
    // node-postgres otherwise treats require as verify-full, even on a self-signed database.
    if (mode === 'require' && !options.has('uselibpqcompat')) options.set('uselibpqcompat', 'true');
    const api = db.href;
    options.delete('uselibpqcompat');
    if (
      ['verify-ca', 'verify-full'].includes(mode) &&
      !options.has('sslrootcert') &&
      !options.has('sslfactory')
    ) {
      options.set('sslfactory', 'org.postgresql.ssl.DefaultJavaSSLFactory');
    }
    return {
      api,
      keycloak: {
        KC_DB: 'postgres',
        KC_DB_URL: `jdbc:postgresql://${db.host}${db.pathname}${db.search}`,
        KC_DB_USERNAME: decodeURIComponent(db.username),
        KCRAW_DB_PASSWORD: decodeURIComponent(db.password),
      },
    };
  } catch {
    // A URL parsing error can contain the password.
    throw new Error('DATABASE_URL must be a PostgreSQL URL with a user, password and database');
  }
}

export function settings(env) {
  const { origin, host } = publicOrigin(env);
  const db = database(env);
  const { FIRST_ADMIN_PASSWORD, ...apiEnv } = env;
  const APP_SECRET = appSecret(env);
  delete apiEnv.APP_SECRET;
  // A leftover issuer would take precedence over KEYCLOAK_PUBLIC_URL on the API.
  delete apiEnv.OIDC_ISSUER;
  const port = env.PORT || '8080';
  if (!/^[1-9]\d{3,4}$/.test(port) || +port < 1024 || +port > 65535) {
    throw new Error('PORT must be between 1024 and 65535');
  }
  // DigitalOcean's small database allows no schema besides public.
  const oneSchema = env.DB_ONE_SCHEMA === 'true';
  const email = env.BOOTSTRAP_ADMIN_EMAIL?.trim();
  if (email !== 'off' && !/^[a-z0-9._'+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL must be one email address');
  }
  if (FIRST_ADMIN_PASSWORD && !/^[A-Za-z0-9._~+/=-]{16,200}$/.test(FIRST_ADMIN_PASSWORD)) {
    throw new Error('FIRST_ADMIN_PASSWORD needs 16 to 200 letters, digits or . _ ~ + / = -');
  }

  // SeaweedFS also listens for gRPC 10000 ports above each HTTP port.
  const privatePort = (p) => String(+port === p || +port === p + 10000 ? p + 1 : p);
  const files = !env.S3_ENDPOINT && {
    VOLUME_PORT: privatePort(8082),
    MASTER_PORT: privatePort(9333),
    FILER_PORT: privatePort(8888),
    S3_PORT: privatePort(8333),
    S3_ACCESS_KEY_ID: 'lms',
    S3_SECRET_ACCESS_KEY: derive(APP_SECRET, 's3'),
  };
  if (!files) {
    for (const name of ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) {
      if (!env[name]) throw new Error(`Set ${name} with S3_ENDPOINT`);
    }
    const url = URL.parse(env.S3_ENDPOINT);
    if (
      !url ||
      !/^https?:$/.test(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error('S3_ENDPOINT must be an HTTP(S) URL without credentials or query');
    }
  }

  const apiPort = privatePort(4000);
  const webPort = privatePort(3000);
  const authPort = privatePort(8084);
  const auth = `http://127.0.0.1:${authPort}/auth`;
  const publicUrls = { LMS_WEB_URL: origin, KEYCLOAK_PUBLIC_URL: origin + '/auth' };
  const words = {
    LMS_SIGN_IN_TITLE: env.LMS_SIGN_IN_TITLE,
    LMS_SIGN_IN_TEXT: env.LMS_SIGN_IN_TEXT,
  };
  const accounts = {
    BOOTSTRAP_ADMIN_EMAIL: email === 'off' ? '' : email,
    SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts',
    SIGN_IN_ACCOUNTS_CLIENT_SECRET: derive(APP_SECRET, 'invite-client'),
    // Only false turns the admins' one-time code off, for the first account too.
    REQUIRE_ADMIN_MFA: env.REQUIRE_ADMIN_MFA || 'true',
  };
  return {
    caddy: {
      PORT: port,
      PUBLIC_HOST: host,
      API_PORT: apiPort,
      WEB_PORT: webPort,
      AUTH_PORT: authPort,
    },
    files,
    api: {
      ...apiEnv,
      ...publicUrls,
      ...accounts,
      PORT: apiPort,
      LMS_API_BIND_HOST: '127.0.0.1',
      DATABASE_URL: db.api,
      MIGRATE_ON_START: 'true',
      DB_EXTRA_SCHEMAS: oneSchema ? '' : 'keycloak',
      OIDC_REALM: 'lms',
      OIDC_AUDIENCE: 'lms-web',
      OIDC_JWKS_URL: auth + '/realms/lms/protocol/openid-connect/certs',
      SIGN_IN_ACCOUNTS_URL: auth,
      SIGN_IN_ACCOUNTS_REALM: 'lms',
      SCIM_BASE_URL: origin + '/scim/v2',
      S3_ANONYMOUS: 'false',
      // Encrypts saved AI provider keys: 32 bytes in base64.
      CONNECTOR_SECRETS_KEY:
        env.CONNECTOR_SECRETS_KEY ||
        Buffer.from(derive(APP_SECRET, 'connector-secrets'), 'hex').toString('base64'),
      ...(files && {
        S3_ACCESS_KEY_ID: files.S3_ACCESS_KEY_ID,
        S3_SECRET_ACCESS_KEY: files.S3_SECRET_ACCESS_KEY,
        S3_BUCKET: 'lms',
        S3_ENDPOINT: 'http://127.0.0.1:' + files.S3_PORT,
      }),
    },
    keycloak: {
      ...db.keycloak,
      ...accounts,
      KC_DB_SCHEMA: oneSchema ? 'public' : 'keycloak',
      KC_DB_POOL_INITIAL_SIZE: '1',
      KC_DB_POOL_MIN_SIZE: '1',
      KC_DB_POOL_MAX_SIZE: '5',
      KC_CACHE: 'local',
      KC_HOSTNAME: publicUrls.KEYCLOAK_PUBLIC_URL,
      KC_HTTP_ENABLED: 'true',
      KC_HTTP_HOST: '127.0.0.1',
      KC_HTTP_PORT: authPort,
      KC_HTTP_RELATIVE_PATH: '/auth',
      KC_PROXY_HEADERS: 'xforwarded',
      KC_BOOTSTRAP_ADMIN_USERNAME: 'admin',
      KC_BOOTSTRAP_ADMIN_PASSWORD: derive(APP_SECRET, 'keycloak'),
      LMS_WEB_URL: origin,
      ...words,
      LMS_EMAIL_CODE: env.LMS_EMAIL_CODE,
      // Password resets use the same optional mail server as API invites.
      SMTP_HOST: env.SMTP_HOST,
      SMTP_PORT: env.SMTP_PORT,
      SMTP_USER: env.SMTP_USER,
      SMTP_PASSWORD: env.SMTP_PASSWORD,
      SMTP_SECURE: env.SMTP_SECURE,
      MAIL_FROM: env.MAIL_FROM,
      FIRST_ADMIN_PASSWORD:
        email === 'off' ? '' : FIRST_ADMIN_PASSWORD || derive(APP_SECRET, 'first-admin'),
      JAVA_OPTS_KC_HEAP: '-Xms64m -Xmx512m',
      KC_OPTS: '-Xmx96m',
    },
    web: {
      ...publicUrls,
      ...words,
      LMS_NAME: env.LMS_NAME,
      LMS_LOGO: env.LMS_LOGO,
      LMS_LOGO_ON_LIGHT: env.LMS_LOGO_ON_LIGHT,
      LMS_COACH_URL: env.LMS_COACH_URL,
      LMS_COACH_NAME: env.LMS_COACH_NAME,
      LMS_COACH_IMAGE: env.LMS_COACH_IMAGE,
      LEARNER_THEME: env.LEARNER_THEME,
      HOSTNAME: '127.0.0.1',
      PORT: webPort,
      API_BASE_URL: 'http://127.0.0.1:' + apiPort,
      OIDC_INTERNAL_ISSUER: auth + '/realms/lms',
    },
  };
}

async function start({ caddy, api, keycloak, web, files }) {
  const home = mkdtempSync(tmpdir() + '/lms-');
  const children = [];
  let stopping = false;

  // Each service has its own process group, including Keycloak's background setup scripts.
  function stop(code) {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    function signalAll(signal) {
      for (const child of children) {
        if (!child.pid) continue;
        try {
          process.kill(-child.pid, signal);
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
      }
    }
    signalAll('SIGTERM');
    setTimeout(() => signalAll('SIGKILL'), 8000).unref();
  }
  process.on('SIGTERM', () => stop(0));
  process.on('SIGINT', () => stop(0));

  function run(command, args, env, cwd) {
    if (stopping) return;
    const child = spawn(command, args, {
      cwd,
      detached: true,
      stdio: 'inherit',
      env: { PATH: process.env.PATH, ...env, HOME: home, NODE_ENV: 'production' },
    });
    children.push(child);
    child.on('error', ({ code }) => {
      console.error(`${command} could not start (${code})`);
      stop(1);
    });
    child.on('exit', () => {
      if (!stopping) console.error(`${command} stopped unexpectedly`);
      stop(1);
    });
  }

  async function waitFor(url) {
    const end = Date.now() + 300_000;
    while (!stopping && Date.now() < end) {
      const response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(2000),
      }).catch(() => null);
      await response?.body?.cancel();
      if (response?.ok) return;
      await sleep(1000);
    }
    if (!stopping) {
      console.error(`Timed out waiting for ${url}`);
      stop(1);
    }
  }

  try {
    run('caddy', ['run', '--config', '/app/Caddyfile'], caddy);
    if (files)
      run(
        '/app/seaweedfs-start.sh',
        ['--loopback'],
        { ...files, S3_CONFIG_PATH: home + '/s3.json' },
        '/data',
      );
    run('node', ['--import', './dist/instrument.js', 'dist/index.js'], api, '/app/api');
    // The API starts listening only after migrations and schema creation.
    await waitFor(web.API_BASE_URL + '/health');
    run('/opt/keycloak/bin/keycloak-start.sh', ['--optimized'], keycloak);
    await waitFor(web.OIDC_INTERNAL_ISSUER);
    run('node', ['apps/web/server.js'], web, '/app/web');
  } catch {
    // A spawn error can include the value of an environment variable.
    console.error('Could not start the trial services');
    stop(1);
  }
}

if (import.meta.main) {
  try {
    if (process.argv[2] === '--first-admin-password') {
      if (!process.stdout.isTTY) throw new Error('Read the first password in a private terminal');
      const password =
        process.env.FIRST_ADMIN_PASSWORD || derive(appSecret(process.env), 'first-admin');
      process.stdout.write(password + '\n');
    } else {
      await start(settings(process.env));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
