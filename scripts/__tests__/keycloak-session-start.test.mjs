import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';

// Mirror the image's bin directory. Run the real wrapper and apply script with
// a local readiness endpoint and stand-ins for the two Keycloak JVMs.
function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'keycloak-start-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const script of [
    'docker/keycloak-start.sh',
    'keycloak/apply-session-length.sh',
    'keycloak/apply-sign-in-words.sh',
    'keycloak/create-invite-client.sh',
    'keycloak/apply-password-reset.sh',
    'keycloak/password-reset-flow.sh',
    'keycloak/password-reset-mail.sh',
  ]) {
    copyFileSync(join('deploy', script), join(dir, basename(script)));
  }
  const stub = (name, script) =>
    writeFileSync(join(dir, name), '#!/bin/bash\n' + script, { mode: 0o700 });
  stub('sleep', 'exec /bin/sleep 0.01');
  stub(
    'kc.sh',
    `
      [[ ! -v KC_CLI_PASSWORD ]] || exit 2
      touch started
      echo "$$ $*"
      echo "console=$KC_FEATURES_DISABLED"
      echo "proxy=\${KC_PROXY_HEADERS-unset}"
      exit 17
    `,
  );
  stub(
    'kcadm.sh',
    `
      echo "$*" >> calls
      # The start script reads the client ID from "get" and discards all other output.
      if [[ "$1" == get ]]; then echo "\${REALM:-client-123}"; else echo "$KC_CLI_PASSWORD"; fi
      echo "$KC_CLI_PASSWORD" >&2
      [[ "$KC_CLI_PASSWORD" == "$KC_BOOTSTRAP_ADMIN_PASSWORD" && -n "$KC_CLI_PASSWORD" ]] || exit 2
      (( $(wc -l < calls) > FAILURES ))
    `,
  );

  return dir;
}

async function readiness(t, dir, readyAfter, prefix) {
  let probes = 0;
  const server = createServer((req, res) => {
    if (req.url !== `${prefix}/realms/lms`) {
      return res.writeHead(404).end();
    }
    // A foreground apply would deadlock waiting for kc.sh to start.
    if (!existsSync(join(dir, 'started'))) {
      return res.writeHead(503).end();
    }
    probes++;
    if (probes <= readyAfter + 1) {
      assert.ok(!existsSync(join(dir, 'calls')), 'attempted login before readiness');
    }
    res.writeHead(probes > readyAfter ? 200 : 503).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { port: server.address().port, count: () => probes };
}

async function start(t, settings, { readyAfter = 0, failures = 0, args = [], prefix = '' } = {}) {
  const dir = sandbox(t);
  const file = join(dir, 'calls');
  const { port, count } = await readiness(t, dir, readyAfter, prefix);
  const secret = randomUUID();
  const child = spawn('bash', ['-x', './keycloak-start.sh', ...args], {
    cwd: dir,
    timeout: 5000,
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      KC_HTTP_PORT: String(port),
      KC_HOSTNAME: 'https://auth.example.test',
      KC_BOOTSTRAP_ADMIN_USERNAME: 'operator',
      KC_BOOTSTRAP_ADMIN_PASSWORD: secret,
      KEYCLOAK_URL: 'https://unused.example.test',
      FAILURES: String(failures),
      ...settings,
    },
  });
  let log = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => (log += chunk));
  }
  const [status] = await once(child, 'close');
  const calls = existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : [];
  assert.ok(!(log + calls.join('\n')).includes(secret), 'bootstrap password leaked');
  assert.equal(status, 17, log);
  // exec preserves the entrypoint PID for platform signals, even if applying fails.
  assert.ok(
    log.includes(`${child.pid} ${args.length ? args.join(' ') : 'start --import-realm'}`),
    log,
  );
  // Every start also looks once whether a password reset has to go off. See the last tests.
  const aboutReset = (call) => call.startsWith('get realms/lms ');
  return {
    calls: calls.filter((call) => !aboutReset(call)),
    resetCalls: calls.filter(aboutReset),
    log,
    probes: count(),
    port,
  };
}

test('with nothing set, Keycloak is only asked if a password reset has to go off', async (t) => {
  const { calls, resetCalls, log } = await start(t, {});
  assert.deepEqual(calls, []);
  assert.equal(resetCalls.length, 1);
  assert.doesNotMatch(log, /password reset|WARNING/);
});

test('with nothing set and no bootstrap password, Keycloak is left alone', async (t) => {
  const { calls, resetCalls, probes, log } = await start(t, { KC_BOOTSTRAP_ADMIN_PASSWORD: '' });
  assert.equal(probes, 0);
  assert.deepEqual([...calls, ...resetCalls], []);
  assert.doesNotMatch(log, /WARNING/);
});

test('waits for the realm, then retries a failed local update with bootstrap credentials', async (t) => {
  const { calls, probes, port, log } = await start(
    t,
    { LMS_SSO_IDLE_SECONDS: '1200' },
    {
      readyAfter: 2,
      failures: 1,
    },
  );
  assert.ok(probes >= 3);
  assert.equal(calls.length, 2);
  assert.equal(calls[0], calls[1]);
  assert.ok(calls[0].includes(`--server http://127.0.0.1:${port} --realm master --user operator`));
  assert.match(calls[0], /-s ssoSessionIdleTimeout=1200\b/);
  assert.doesNotMatch(calls[0], /--password/);
  assert.match(log, /session lengths applied/i);
});

test('Compose runs in production with only the offline max overridden', async (t) => {
  const { calls, log } = await start(t, {
    LMS_OFFLINE_MAX_SECONDS: '7200',
    KC_ADMIN_CONSOLE: 'on',
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0], /-s offlineSessionMaxLifespan=7200\b/);
  assert.match(log, /console=$/m);
});

test('Keycloak never sees a blank proxy setting, which it refuses to start with', async (t) => {
  for (const [value, seen] of [
    ['', 'unset'],
    [' ', 'unset'],
    ['xforwarded', 'xforwarded'],
  ]) {
    const { log } = await start(t, { KC_PROXY_HEADERS: value });
    assert.match(log, new RegExp(`^proxy=${seen}$`, 'm'));
  }
});

test('reaches a Keycloak served under a context path', async (t) => {
  for (const [value, prefix] of [
    ['/', ''],
    ['/auth', '/auth'],
    ['/auth/', '/auth'],
  ]) {
    const settings = { LMS_SSO_IDLE_SECONDS: '1200', KC_HTTP_RELATIVE_PATH: value };
    const { calls, port } = await start(t, settings, { prefix });
    assert.equal(calls.length, 1, value);
    assert.ok(calls[0].includes(`--server http://127.0.0.1:${port}${prefix} --realm`), value);
  }
});

test('applies the web address first, then session lengths, under a context path', async (t) => {
  const { calls, log, port } = await start(
    t,
    {
      LMS_WEB_URL: 'web.example.test',
      LMS_SSO_IDLE_SECONDS: '1200',
      KC_HTTP_RELATIVE_PATH: '/auth',
    },
    { prefix: '/auth' },
  );
  assert.match(log, /applied LMS_WEB_URL to lms-web/);
  assert.deepEqual(
    calls.map((call) => call.split(' ')[0]),
    ['get', 'update', 'update'],
  );
  for (const call of calls) {
    assert.ok(call.includes(`--server http://127.0.0.1:${port}/auth `));
  }
  assert.match(log, /session lengths applied/i);
});

test('a failed web address update does not stop the session lengths', async (t) => {
  const settings = { LMS_WEB_URL: 'web.example.test', LMS_SSO_IDLE_SECONDS: '1200' };
  const { calls, log } = await start(t, settings, { failures: 3 });
  assert.match(log, /failed to apply LMS_WEB_URL/);
  assert.match(calls.at(-1), /-s ssoSessionIdleTimeout=1200\b/);
  assert.match(log, /session lengths applied/i);
});

test('development mode starts without a public hostname', async (t) => {
  const { calls } = await start(
    t,
    { KC_HOSTNAME: undefined },
    { args: ['start-dev', '--import-realm'] },
  );
  assert.deepEqual(calls, []);
});

test('gives up if the realm never becomes ready without attempting a login', async (t) => {
  const { calls, probes, log } = await start(
    t,
    { LMS_ACCESS_TOKEN_SECONDS: '120' },
    { readyAfter: Infinity },
  );
  // At most 60 for the session lengths, and as many for the look at the password reset.
  assert.ok(probes > 1 && probes <= 120);
  assert.deepEqual(calls, []);
  assert.match(log, /session lengths.*failed/i);
});

test('limits retries and warns without interrupting Keycloak on a permanent failure', async (t) => {
  const { calls, log } = await start(t, { LMS_REMEMBER_ME_IDLE_SECONDS: '900' }, { failures: 99 });
  assert.equal(calls.length, 3);
  assert.match(log, /session lengths.*failed/i);
});

test('missing bootstrap password skips the background login with a warning', async (t) => {
  const { calls, log } = await start(t, {
    LMS_SSO_MAX_SECONDS: '9000',
    KC_BOOTSTRAP_ADMIN_PASSWORD: '',
  });
  assert.deepEqual(calls, []);
  assert.match(log, /bootstrap password/i);
});

test('uses the Keycloak 26.8 bootstrap username when only the password is provided', async (t) => {
  const { calls } = await start(t, {
    LMS_REMEMBER_ME_MAX_SECONDS: '14400',
    KC_BOOTSTRAP_ADMIN_USERNAME: undefined,
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0], /--user temp-admin\b/);
  assert.match(calls[0], /-s ssoSessionMaxLifespanRememberMe=14400\b/);
});

test('invalid overrides never reach the CLI or stop Keycloak, and the log names them', async (t) => {
  for (const [settings, problem] of [
    [{ LMS_OFFLINE_IDLE_SECONDS: '' }, /ERROR: LMS_OFFLINE_IDLE_SECONDS must be a positive/],
    [{ LMS_SSO_IDLE_SECONDS: '60' }, /ERROR: LMS_SSO_IDLE_SECONDS must be .*\(300 to /],
    [{ LMS_SSO_IDLE_SECONDS: '40000' }, /ERROR: LMS_SSO_IDLE_SECONDS must be <= LMS_SSO_MAX/],
  ]) {
    const { calls, log } = await start(t, settings);
    assert.deepEqual(calls, []);
    assert.match(log, /session lengths failed/i);
    assert.equal(log.match(/ERROR: /g)?.length, 1, log);
    assert.match(log, problem);
  }
});

const INVITES = {
  SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts',
  SIGN_IN_ACCOUNTS_CLIENT_SECRET: 'x'.repeat(32),
};

test('makes the invite client last, and only when both of its settings are there', async (t) => {
  for (const [settings, expected] of [
    [{ SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts', SIGN_IN_ACCOUNTS_CLIENT_SECRET: '' }, []],
    [{ SIGN_IN_ACCOUNTS_CLIENT_ID: '', SIGN_IN_ACCOUNTS_CLIENT_SECRET: 'x'.repeat(32) }, []],
    [{ ...INVITES, LMS_SSO_IDLE_SECONDS: '1200' }, ['update', 'get']],
  ]) {
    const { calls, log } = await start(t, settings);
    assert.deepEqual([...new Set(calls.map((call) => call.split(' ')[0]))], expected, log);
    assert.ok(!log.includes(INVITES.SIGN_IN_ACCOUNTS_CLIENT_SECRET), 'the secret was shown');
  }
});

test('a bad invite client setting is named once, and does not stop Keycloak', async (t) => {
  const { calls, log } = await start(t, { ...INVITES, SIGN_IN_ACCOUNTS_CLIENT_ID: 'Bad ID' });
  assert.deepEqual(calls, []);
  assert.match(log, /WARNING: LMS invite client failed.* SIGN_IN_ACCOUNTS_CLIENT_ID must be /);
  assert.equal(log.match(/ERROR: /g)?.length, 1, log);
});

const MAIL = {
  SMTP_HOST: 'mail.example.test',
  SMTP_PORT: '587',
  MAIL_FROM: 'no-reply@example.test',
};

test('says whether the password reset went on, went off or was left alone', async (t) => {
  for (const [realm, settings, said] of [
    ['"lms.password-reset" : "on", "resetPasswordAllowed" : true', {}, 'turned off'],
    ['"resetPasswordAllowed" : true', MAIL, 'left alone: it was set up by hand'],
    ['"lms.password-reset" : "on"', MAIL, 'left alone: an administrator turned it off'],
  ]) {
    const { log } = await start(t, { ...settings, REALM: realm });
    assert.match(log, new RegExp(`^LMS password reset ${said}\\.$`, 'm'));
  }
});

test('a bad mail setting is named once, without its value, and does not stop Keycloak', async (t) => {
  const { calls, log } = await start(t, { ...MAIL, SMTP_PORT: 'wrong-port' });
  assert.deepEqual(calls, []);
  assert.match(log, /WARNING: LMS password reset failed.* SMTP_PORT must be /);
  assert.equal(log.match(/ERROR: /g)?.length, 1, log);
});

test('mail settings without a bootstrap password get a warning', async (t) => {
  const { log } = await start(t, { ...MAIL, KC_BOOTSTRAP_ADMIN_PASSWORD: '' });
  assert.match(log, /WARNING: No bootstrap password\. Skipping LMS password reset\./);
});
