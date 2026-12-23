import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { after, test } from 'node:test';

const realm = JSON.parse(readFileSync('deploy/keycloak/lms-realm.json', 'utf8'));
const bin = mkdtempSync(join(tmpdir(), 'kcadm-'));
after(() => rmSync(bin, { recursive: true, force: true }));
writeFileSync(
  join(bin, 'kcadm.sh'),
  `#!/bin/bash
if [[ -n "$CHECK_CLI_PASSWORD" && "$KC_CLI_PASSWORD" != test-password ]]; then exit 2; fi
printf "%s\\n" "$@"
exit "\${CLI_STATUS:-0}"
`,
  {
    mode: 0o755,
  },
);

const run = (env = {}) =>
  spawnSync('bash', ['deploy/keycloak/apply-session-length.sh'], {
    env: { PATH: `${bin}:${process.env.PATH}`, ...env },
    encoding: 'utf8',
  });

function applied(env, server = 'http://localhost:8080', user = 'admin') {
  const result = run(env);
  assert.equal(result.status, 0, result.stderr);
  const args = result.stdout.trim().split('\n');
  assert.deepEqual(args.slice(0, 2), ['update', 'realms/lms']);
  assert.ok(!args.includes('-n'), 'a partial update resets the device-code settings');
  assert.ok(args.includes('--no-config'));
  assert.equal(args[args.indexOf('--realm') + 1], 'master');
  assert.equal(args[args.indexOf('--server') + 1], server);
  assert.equal(args[args.indexOf('--user') + 1], user);
  assert.ok(!args.includes('--password'));
  return Object.fromEntries(
    args.filter((_, i) => args[i - 1] === '-s').map((arg) => arg.split('=')),
  );
}

function rejected(env, message) {
  const result = run(env);
  assert.equal(result.status, 1);
  assert.match(result.stderr, message);
  assert.equal(result.stdout, '', 'kcadm should not run for invalid values');
}

test('applying without overrides restores all realm session defaults', () => {
  const settings = applied();
  assert.equal(Object.keys(settings).length, 8);
  assert.equal(settings.offlineSessionIdleTimeout, '1800');
  assert.equal(settings.offlineSessionMaxLifespan, '36000');
  assert.equal(settings.offlineSessionMaxLifespanEnabled, 'true');
  for (const [key, value] of Object.entries(settings)) {
    assert.equal(value, String(realm[key]), key);
  }
});

test('sends only the requested times and offline cap flag to the selected Keycloak server', () => {
  const env = {
    KEYCLOAK_URL: 'https://id.example.org',
    KEYCLOAK_ADMIN_USER: 'operator',
    LMS_SSO_IDLE_SECONDS: '900',
    LMS_SSO_MAX_SECONDS: '7200',
    LMS_REMEMBER_ME_IDLE_SECONDS: '3600',
    LMS_REMEMBER_ME_MAX_SECONDS: '43200',
    LMS_ACCESS_TOKEN_SECONDS: '120',
    LMS_OFFLINE_IDLE_SECONDS: '86400',
    LMS_OFFLINE_MAX_SECONDS: '172800',
  };
  assert.deepEqual(applied(env, env.KEYCLOAK_URL, env.KEYCLOAK_ADMIN_USER), {
    ssoSessionIdleTimeout: '900',
    ssoSessionMaxLifespan: '7200',
    ssoSessionIdleTimeoutRememberMe: '3600',
    ssoSessionMaxLifespanRememberMe: '43200',
    accessTokenLifespan: '120',
    offlineSessionIdleTimeout: '86400',
    offlineSessionMaxLifespan: '172800',
    offlineSessionMaxLifespanEnabled: 'true',
  });
});

test('allows idle equal to maximum and uses defaults for unset variables', () => {
  const settings = applied({
    LMS_SSO_MAX_SECONDS: '1800',
    LMS_REMEMBER_ME_IDLE_SECONDS: '36000',
    LMS_OFFLINE_MAX_SECONDS: '1800',
  });
  assert.equal(settings.ssoSessionIdleTimeout, settings.ssoSessionMaxLifespan);
  assert.equal(settings.ssoSessionIdleTimeoutRememberMe, settings.ssoSessionMaxLifespanRememberMe);
  assert.equal(settings.offlineSessionIdleTimeout, settings.offlineSessionMaxLifespan);
});

test('accepts the minimum for every lifetime', () => {
  applied({
    LMS_SSO_IDLE_SECONDS: '300',
    LMS_SSO_MAX_SECONDS: '900',
    LMS_REMEMBER_ME_IDLE_SECONDS: '300',
    LMS_REMEMBER_ME_MAX_SECONDS: '900',
    LMS_OFFLINE_IDLE_SECONDS: '300',
    LMS_OFFLINE_MAX_SECONDS: '900',
    LMS_ACCESS_TOKEN_SECONDS: '60',
  });
});

test('invalid input reports the usable range for that setting', () => {
  rejected({ LMS_ACCESS_TOKEN_SECONDS: '0' }, /LMS_ACCESS_TOKEN_SECONDS.*60 to 3600/);
  rejected({ LMS_OFFLINE_MAX_SECONDS: '' }, /LMS_OFFLINE_MAX_SECONDS.*900 to 2147483647/);
});

test('allows a one-hour access token equal to both online idle limits', () => {
  const settings = applied({
    LMS_SSO_IDLE_SECONDS: '3600',
    LMS_REMEMBER_ME_IDLE_SECONDS: '3600',
    LMS_ACCESS_TOKEN_SECONDS: '3600',
    LMS_OFFLINE_MAX_SECONDS: '2147483647',
  });
  assert.equal(settings.accessTokenLifespan, '3600');
  assert.equal(settings.offlineSessionMaxLifespan, '2147483647');
});

for (const [name, value] of [
  ['LMS_SSO_IDLE_SECONDS', '0'],
  ['LMS_SSO_MAX_SECONDS', '-1'],
  ['LMS_REMEMBER_ME_IDLE_SECONDS', '1.5'],
  ['LMS_REMEMBER_ME_MAX_SECONDS', '1h'],
  ['LMS_ACCESS_TOKEN_SECONDS', ''],
  ['LMS_OFFLINE_IDLE_SECONDS', '2147483648'],
  ['LMS_OFFLINE_MAX_SECONDS', '2147483648'],
  ['LMS_OFFLINE_MAX_SECONDS', '036000'],
  ['LMS_ACCESS_TOKEN_SECONDS', '18446744073709551617'],
]) {
  test(`rejects ${name}=${value} before contacting Keycloak`, () => {
    rejected({ [name]: value }, new RegExp(`${name}.*positive integer`));
  });
}

for (const prefix of ['LMS_SSO', 'LMS_REMEMBER_ME', 'LMS_OFFLINE']) {
  const idle = `${prefix}_IDLE_SECONDS`;
  const max = `${prefix}_MAX_SECONDS`;

  test(`rejects ${prefix} idle below five minutes before contacting Keycloak`, () => {
    rejected({ [idle]: '299', LMS_ACCESS_TOKEN_SECONDS: '60' }, new RegExp(`${idle}.*300`));
  });

  test(`rejects ${prefix} maximum below fifteen minutes before contacting Keycloak`, () => {
    rejected({ [idle]: '300', [max]: '899' }, new RegExp(`${max}.*900`));
  });

  test(`rejects ${prefix} idle longer than maximum before contacting Keycloak`, () => {
    rejected({ [max]: '1799' }, new RegExp(`${idle}.*${max}`));
  });
}

for (const value of ['59', '3601']) {
  test(`rejects an access token lifespan of ${value} seconds before contacting Keycloak`, () => {
    rejected(
      {
        LMS_SSO_IDLE_SECONDS: '7200',
        LMS_REMEMBER_ME_IDLE_SECONDS: '7200',
        LMS_ACCESS_TOKEN_SECONDS: value,
      },
      /LMS_ACCESS_TOKEN_SECONDS.*60.*3600/,
    );
  });
}

for (const name of ['LMS_SSO_IDLE_SECONDS', 'LMS_REMEMBER_ME_IDLE_SECONDS']) {
  test(`rejects an access token that outlasts ${name} before contacting Keycloak`, () => {
    rejected(
      { [name]: '300', LMS_ACCESS_TOKEN_SECONDS: '301' },
      new RegExp(`LMS_ACCESS_TOKEN_SECONDS.*${name}`),
    );
  });
}

test('passes the caller’s password to kcadm via the environment only', () => {
  const result = run({ KC_CLI_PASSWORD: 'test-password', CHECK_CLI_PASSWORD: '1' });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, /test-password|--password/);
});

test('surfaces a failed admin update', () => {
  assert.equal(run({ CLI_STATUS: '7' }).status, 7);
});
