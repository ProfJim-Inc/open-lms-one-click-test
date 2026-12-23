import { strict as assert } from 'node:assert';
import { execFile, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';

const runWith = (extra, args = ['--print-env']) =>
  spawnSync('bash', ['deploy/docker/keycloak-start.sh', ...args], {
    env: {
      PATH: process.env.PATH,
      DATABASE_URL: 'postgres://u:pw@h/db',
      KC_HOSTNAME: 'https://id.example.com',
      ...extra,
    },
    encoding: 'utf8',
  });

const run = (databaseUrl) => runWith({ DATABASE_URL: databaseUrl });

test('turns a platform Postgres URL into Keycloak JDBC settings', () => {
  const r = run('postgresql://lms:secret@dpg-abc-a:5432/lms');
  assert.equal(r.status, 0);
  assert.match(
    r.stdout,
    /KC_DB=postgres KC_DB_URL=jdbc:postgresql:\/\/dpg-abc-a:5432\/lms KC_DB_USERNAME=lms password_length=6/,
  );
});

test('escapes slashes in group names, so two groups never share a path', () => {
  assert.match(run('postgres://u:pw@h/db').stdout, /^escape_group_slashes=true$/m);
});

test('defaults the port when the URL has none', () => {
  const r = run('postgres://u:pw@host/db');
  assert.match(r.stdout, /KC_DB_URL=jdbc:postgresql:\/\/host:5432\/db /);
});

test('keeps the TLS options from the URL', () => {
  const r = run('postgres://u:pw@host:5432/db?sslmode=verify-full&sslrootcert=/etc/ca.pem');
  assert.equal(r.status, 0);
  assert.match(
    r.stdout,
    /KC_DB_URL=jdbc:postgresql:\/\/host:5432\/db\?sslmode=verify-full&sslrootcert=\/etc\/ca.pem /,
  );
});

test('decodes a URL-encoded password', () => {
  const r = run('postgres://u:p%40ss@h:5432/db');
  assert.match(r.stdout, /password_length=4/);
});

test('refuses a URL that is not Postgres', () => {
  assert.equal(run('mysql://u:p@h/db').status, 1);
});

test('uses the Render public URL as the hostname, with a private backchannel', () => {
  for (const hostname of [undefined, '', '   ']) {
    const r = runWith({
      KC_HOSTNAME: hostname,
      RENDER_EXTERNAL_URL: 'https://auth-x.onrender.com',
    });
    assert.match(
      r.stdout,
      /KC_HOSTNAME=https:\/\/auth-x\.onrender\.com KC_HOSTNAME_BACKCHANNEL_DYNAMIC=true/,
    );
  }
});

test('refuses to start before waiting for the API if no public hostname is available', () => {
  for (const hostname of [undefined, '', '   ']) {
    const r = runWith({ KC_HOSTNAME: hostname, KC_WAIT_FOR: 'invalid' }, []);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /KC_HOSTNAME/);
    assert.match(r.stderr, /RENDER_EXTERNAL_URL/);
  }
});

test('an explicit KC_HOSTNAME wins over the Render URL', () => {
  const r = runWith({ KC_HOSTNAME: 'https://id.example.com', RENDER_EXTERNAL_URL: 'https://x' });
  assert.match(r.stdout, /KC_HOSTNAME=https:\/\/id\.example\.com /);
});

test('turns the admin console off unless KC_ADMIN_CONSOLE=on', () => {
  assert.match(runWith({}).stdout, /KC_FEATURES_DISABLED=admin$/m);
  assert.match(
    runWith({ KC_FEATURES_DISABLED: 'impersonation' }).stdout,
    /KC_FEATURES_DISABLED=impersonation,admin$/m,
  );
  assert.match(runWith({ KC_ADMIN_CONSOLE: 'on' }).stdout, /KC_FEATURES_DISABLED=$/m);
});

test('a bare host name keeps the default backchannel, which Keycloak requires', () => {
  const r = runWith({ KC_HOSTNAME: 'id.example.com' });
  assert.match(r.stdout, /KC_HOSTNAME=id\.example\.com KC_HOSTNAME_BACKCHANNEL_DYNAMIC= /);
});

test('an explicit KC_HOSTNAME_BACKCHANNEL_DYNAMIC is kept', () => {
  const r = runWith({
    KC_HOSTNAME: 'https://id.example.com',
    KC_HOSTNAME_BACKCHANNEL_DYNAMIC: 'false',
  });
  assert.match(r.stdout, /KC_HOSTNAME_BACKCHANNEL_DYNAMIC=false /);
});

test('refuses a KC_WAIT_FOR without a port, instead of waiting for nothing', () => {
  const r = runWith({ KC_WAIT_FOR: 'api-host:' }, []);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /must be host:port/);
});

test('exits when the awaited service never answers, so the platform restarts it', () => {
  const r = runWith({ KC_WAIT_FOR: '127.0.0.1:1', KC_WAIT_SECONDS: '1' }, []);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /did not answer/);
});

test('turns a bare web host into an https origin and keeps a full URL', () => {
  assert.match(
    runWith({ LMS_WEB_URL: 'web-x.onrender.com' }).stdout,
    /^LMS_WEB_URL=https:\/\/web-x\.onrender\.com$/m,
  );
  assert.match(
    runWith({ LMS_WEB_URL: 'http://localhost:3000' }).stdout,
    /^LMS_WEB_URL=http:\/\/localhost:3000$/m,
  );
  assert.match(
    runWith({ LMS_WEB_URL: 'https://web.example.org/' }).stdout,
    /^LMS_WEB_URL=https:\/\/web\.example\.org$/m,
  );
  assert.match(runWith({}).stdout, /^LMS_WEB_URL=$/m);
  // The platform's own address counts only while nobody chose another.
  const LMS_WEB_DEFAULT_URL = 'https://web-x.onrender.com';
  assert.match(
    runWith({ LMS_WEB_DEFAULT_URL }).stdout,
    /^LMS_WEB_URL=https:\/\/web-x\.onrender\.com$/m,
  );
  assert.match(
    runWith({ LMS_WEB_DEFAULT_URL, LMS_WEB_URL: 'learn.example.org' }).stdout,
    /^LMS_WEB_URL=https:\/\/learn\.example\.org$/m,
  );
  assert.match(
    runWith({ LMS_WEB_URL: 'https://[::1]:4430' }).stdout,
    /^LMS_WEB_URL=https:\/\/\[::1\]:4430$/m,
  );
  assert.match(
    runWith({ LMS_WEB_URL: 'HTTP://127.0.0.1:80' }).stdout,
    /^LMS_WEB_URL=http:\/\/127\.0\.0\.1$/m,
  );
  assert.match(
    runWith({ LMS_WEB_URL: 'WEB.EXAMPLE.ORG:443' }).stdout,
    /^LMS_WEB_URL=https:\/\/web\.example\.org$/m,
  );
});

test('keeps invalid web origins out of the first import and out of logs', () => {
  for (const value of [
    'ftp://example.org',
    'https://',
    'https://user:private@example.org',
    'private@example.org',
    'https://web.example.org/path',
    'web.example.org?private',
    'web.example.org#private',
    'https://web.example.org\\private',
    'web.example.org:abc',
    'web.example.org:65536',
    'web.example.org:0',
    'web.example.org//',
    'web..example.org',
    'web.123',
    '127.0.0.999',
    'web.example.org\nprivate',
    '*.example.org',
    'https://[:::]',
  ]) {
    const r = runWith({ LMS_WEB_URL: value });
    assert.equal(r.status, 0, value);
    assert.match(r.stderr, /LMS_WEB_URL.*origin/, value);
    assert.match(r.stdout, /^LMS_WEB_URL=$/m);
    assert.doesNotMatch(r.stdout + r.stderr, /private/);
  }
});

// Run the entrypoint next to stand-ins for the two Keycloak executables in the image.
async function startKeycloak(t, extra = {}, listening = true) {
  const bin = mkdtempSync(join(tmpdir(), 'kc-start-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  let probes = 0;
  const server = createServer((req, res) => {
    assert.equal(req.url, '/realms/lms');
    probes += 1;
    // No admin call before the first answer that the realm is ready.
    if (probes <= 2) {
      assert.equal(readFileSync(join(bin, 'calls'), 'utf8'), '');
    }
    // Health checks let the HTTP listener start before Keycloak finishes bootstrapping.
    res.writeHead(probes === 1 ? 503 : 200).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  if (listening) t.after(() => server.close());
  else server.close();

  copyFileSync('deploy/docker/keycloak-start.sh', join(bin, 'start.sh'));
  const stub = (name, body) =>
    writeFileSync(join(bin, name), '#!/bin/bash\n' + body, { mode: 0o755 });
  stub('kc.sh', 'echo "$* origin=${LMS_WEB_URL-unset} pid=$$"');
  stub('sleep', 'exit 0');
  // Every start asks this one, which has tests of its own.
  stub('apply-password-reset.sh', 'echo unchanged');
  stub(
    'kcadm.sh',
    `
    echo "$*" >> calls
    echo "$KC_BOOTSTRAP_ADMIN_PASSWORD" >&2
    [[ "$KC_CLI_PASSWORD" == "$KC_BOOTSTRAP_ADMIN_PASSWORD" ]] || exit 1
    if [[ "$1" == get ]]; then
      if [[ -n "$FAIL_FIRST" && ! -e retried ]]; then touch retried; exit 1; fi
      echo "$CLIENT_ID"
    else
      [[ -z "$FAIL_UPDATE" ]] || exit 1
    fi
  `,
  );
  writeFileSync(join(bin, 'calls'), '');
  const run = promisify(execFile)('bash', [join(bin, 'start.sh'), '--verbose'], {
    cwd: bin,
    env: {
      PATH: bin + ':' + process.env.PATH,
      KC_HOSTNAME: 'https://auth.example.org',
      KC_HTTP_PORT: String(port),
      KC_WAIT_FOR: listening ? `127.0.0.1:${port}` : undefined,
      KC_WAIT_SECONDS: '2',
      KC_BOOTSTRAP_ADMIN_USERNAME: 'bootstrap',
      KC_BOOTSTRAP_ADMIN_PASSWORD: 'test-password',
      CLIENT_ID: 'client-123',
      LMS_WEB_URL: 'web.example.org',
      ...extra,
    },
    encoding: 'utf8',
    timeout: 10000,
  });
  const r = await run;
  assert.ok(r.stdout.includes(`pid=${run.child.pid}`), 'Keycloak must stay the main process');
  assert.match(r.stdout, /^start --import-realm --verbose /m);
  const calls = readFileSync(join(bin, 'calls'), 'utf8').trim();
  assert.doesNotMatch(r.stdout + r.stderr + calls, /test-password|private/);
  return { ...r, calls, port, probes };
}

test('retries the admin API and updates only the four lms-web URL settings', async (t) => {
  const { stdout, stderr, calls, port, probes } = await startKeycloak(t, { FAIL_FIRST: '1' });
  // Not ready, ready for the web URL, and ready for the password reset.
  assert.equal(probes, 3);
  assert.match(stdout, /origin=https:\/\/web.example.org/);
  assert.match(stderr, /applied LMS_WEB_URL/);
  const [first, retry, update, extra] = calls.split('\n');
  assert.equal(first, retry);
  assert.match(first, /^get clients /);
  assert.match(first, /-q clientId=lms-web --fields id --format csv --noquotes/);
  for (const call of [first, update]) {
    assert.ok(call.includes(`--server http://127.0.0.1:${port}`));
    assert.match(call, /--no-config/);
    assert.match(call, /--realm master --user bootstrap/);
    assert.match(call, /-r lms\b/);
  }
  assert.match(update, /^update clients\/client-123 /);
  assert.deepEqual(update.split(' -s ').slice(1), [
    'redirectUris=["https://web.example.org/*"]',
    'webOrigins=["https://web.example.org"]',
    'baseUrl=https://web.example.org',
    'attributes."post.logout.redirect.uris"=https://web.example.org/*',
  ]);
  assert.equal(extra, undefined);
});

test('an unavailable admin API or failed update never stops Keycloak', async (t) => {
  const offline = await startKeycloak(t, {}, false);
  assert.equal(offline.calls, '');
  assert.match(offline.stderr, /failed to apply LMS_WEB_URL/);
  const failed = await startKeycloak(t, { FAIL_UPDATE: '1' });
  assert.match(failed.stderr, /failed to apply LMS_WEB_URL/);
  assert.equal(failed.calls.match(/^update /gm)?.length, 3);
});

test('never updates a client without a single matching ID', async (t) => {
  for (const id of ['', 'one\ntwo']) {
    const { stderr, calls } = await startKeycloak(t, { CLIENT_ID: id });
    assert.match(stderr, /failed to apply LMS_WEB_URL/);
    assert.match(calls, /^get clients /);
    assert.doesNotMatch(calls, /^update /m);
  }
});

test('uses the Keycloak default username when only the password is set', async (t) => {
  const { calls, stderr } = await startKeycloak(t, { KC_BOOTSTRAP_ADMIN_USERNAME: undefined });
  assert.match(calls, /--user temp-admin -r lms\b/);
  assert.match(stderr, /applied LMS_WEB_URL/);
});

test('skips admin calls without an origin or credentials and never imports a bad origin', async (t) => {
  for (const value of [undefined, '', 'https://private@web.example.org']) {
    const r = await startKeycloak(t, { LMS_WEB_URL: value });
    assert.equal(r.calls, '');
    assert.match(r.stdout, /origin=unset/);
  }
  const r = await startKeycloak(t, { KC_BOOTSTRAP_ADMIN_PASSWORD: undefined });
  assert.equal(r.calls, '');
  assert.match(r.stderr, /bootstrap admin password/);
});
