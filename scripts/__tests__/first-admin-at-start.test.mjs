import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';

const SCRIPT = resolve('deploy/keycloak/first-admin-at-start.sh');
const EMAIL = 'o.admin+lms@example.org';
const PASSWORD = 'a-test/password+base64==';
const MARKED = /^update realms\/lms -s attributes\."lms\.first-admin"=true /m;

// Runs the real script with a stand-in for Keycloak's admin CLI that keeps what it was sent.
function run(t, settings = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'first-admin-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    join(dir, 'kcadm.sh'),
    `#!/bin/bash\necho "$*" >> "${dir}/calls"\ncase "$1 $2" in 'get realms/lms') echo "\${REALM:-{ \}}" ;; get*) echo "\${ADMINS:-[ ]}" ;; create*) cat > "${dir}/sent" ;; esac\nexit "\${FAIL:-0}"\n`,
    { mode: 0o700 },
  );
  const r = spawnSync('bash', ['-x', SCRIPT], {
    encoding: 'utf8',
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      KEYCLOAK_URL: 'http://127.0.0.1:8080',
      KC_CLI_PASSWORD: 'admin-password',
      BOOTSTRAP_ADMIN_EMAIL: EMAIL,
      FIRST_ADMIN_PASSWORD: PASSWORD,
      ...settings,
    },
  });
  const read = (name) =>
    existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8').trim() : '';
  return { ...r, calls: read('calls'), sent: read('sent') };
}

test('makes the account in one import, with its role and a password for one use', (t) => {
  const r = run(t);
  assert.equal(r.status, 0, r.stderr);
  const [, get, create, mark] = r.calls.split('\n');
  assert.match(mark, MARKED);
  assert.match(get, /^get roles\/lms-admin\/users .*--realm master .*-r lms$/);
  assert.match(create, /^create partialImport -f - .*--realm master .*-r lms$/);
  const { ifResourceExists, users } = JSON.parse(r.sent);
  assert.equal(ifResourceExists, 'SKIP', 'an account that exists must stay as it is');
  assert.equal(users.length, 1);
  const [user] = users;
  assert.equal(user.username, EMAIL);
  assert.equal(user.email, EMAIL);
  assert.equal(user.emailVerified, true);
  assert.deepEqual(user.credentials, [{ type: 'password', value: PASSWORD, temporary: true }]);
  assert.deepEqual(user.requiredActions, ['UPDATE_PASSWORD', 'UPDATE_PROFILE']);
  assert.deepEqual(user.realmRoles, ['lms-admin', 'default-roles-lms']);
});

test('gives the role that asks for a code unless the setting is false, as the API reads it', (t) => {
  const rolesFor = (value) =>
    JSON.parse(run(t, { REQUIRE_ADMIN_MFA: value }).sent).users[0].realmRoles;
  for (const on of ['', 'true', 'yes', ' false ']) {
    assert.deepEqual(rolesFor(on), ['lms-admin', 'default-roles-lms'], on);
  }
  assert.deepEqual(rolesFor('false'), ['default-roles-lms']);
});

test('keeps both passwords out of arguments and output, even when traced', (t) => {
  const r = run(t);
  assert.doesNotMatch(r.stdout + r.stderr + r.calls, /a-test|admin-password/);
});

test('refuses a value it cannot pass on safely, before it calls Keycloak', (t) => {
  const bad = [
    ['BOOTSTRAP_ADMIN_EMAIL', ['', 'nobody', 'a"b@example.org', 'a@example.org b@example.org']],
    ['FIRST_ADMIN_PASSWORD', ['', 'too-short', 'has a space in it ok', 'has"a"quote"in"it"']],
  ];
  for (const [name, values] of bad) {
    for (const value of values) {
      const r = run(t, { [name]: value });
      assert.equal(r.status, 1, value);
      assert.match(r.stderr, new RegExp(`^ERROR: ${name} must be `, 'm'));
      assert.equal(r.calls, '');
    }
  }
});

test('makes the account only once, so a deleted first admin stays deleted', (t) => {
  const r = run(t, { REALM: '{\n  "attributes" : {\n    "lms.first-admin" : "true"\n  }\n}' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.sent, '');
  assert.doesNotMatch(r.calls, /create|update/);
});

test('leaves an install with an admin alone, and remembers it', (t) => {
  const r = run(t, { ADMINS: '[ {\n  "id" : "3f1c"\n} ]' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.sent, '');
  assert.doesNotMatch(r.calls, /create/);
  assert.match(r.calls, MARKED);
});

test('fails when Keycloak does, so the start script tries again', (t) => {
  assert.notEqual(run(t, { FAIL: '1' }).status, 0);
});
