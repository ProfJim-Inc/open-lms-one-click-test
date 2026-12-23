import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';

const SCRIPT = resolve('deploy/keycloak/create-invite-client.sh');
const SECRET = 'a-test-secret/with+base64=chars';
const OURS = {
  id: 'client-1',
  clientId: 'lms-accounts',
  publicClient: false,
  bearerOnly: false,
  serviceAccountsEnabled: true,
  standardFlowEnabled: false,
  implicitFlowEnabled: false,
  directAccessGrantsEnabled: false,
  secret: 'the-secret-it-had-before-1234',
  defaultClientScopes: ['basic', 'roles', 'kc-admin-api'],
  attributes: { 'lms.invite-client': 'true' },
};
const SHAPE = Object.entries(OURS).filter(([, value]) => typeof value === 'boolean');
const byHand = { ...OURS, attributes: { 'other.setting': 'true' }, secret: SECRET };

// Runs the real script with a stand-in for Keycloak's admin CLI that keeps every call.
function run(t, { clients = [], answer = JSON.stringify(clients, null, 2), ...settings } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'invite-client-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'answer'), answer);
  writeFileSync(
    join(dir, 'kcadm.sh'),
    `#!/bin/bash
    echo "$*" >> "${dir}/calls"
    case "$1" in get) cat "${dir}/answer";; create | update) cat > "${dir}/sent";; esac
    [[ "$1" != "\${FAIL_AT:-}" ]]
    `,
    { mode: 0o700 },
  );
  const r = spawnSync('bash', ['-x', SCRIPT], {
    encoding: 'utf8',
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      KEYCLOAK_URL: 'http://127.0.0.1:8080',
      KC_CLI_PASSWORD: 'admin-password',
      SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts',
      SIGN_IN_ACCOUNTS_CLIENT_SECRET: SECRET,
      ...settings,
    },
  });
  const read = (name) =>
    existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8').trim() : '';
  const calls = read('calls').split('\n').filter(Boolean);
  for (const value of [SECRET, 'admin-password']) {
    assert.ok(!(r.stdout + r.stderr + calls.join()).includes(value), 'a secret was shown');
  }
  return { status: r.status, log: r.stderr, calls, sent: read('sent') };
}

const verbs = (calls) => calls.map((call) => call.split(' ')[0]);

test('makes a client that only has a service account, with the one role it needs', (t) => {
  for (const answer of ['[ ]', '[]', '[ ]\n']) {
    const { status, calls, sent } = run(t, { answer });
    assert.equal(status, 0);
    assert.deepEqual(verbs(calls), ['get', 'create', 'add-roles']);
    const client = JSON.parse(sent);
    assert.equal(client.clientId, 'lms-accounts');
    assert.equal(client.secret, SECRET);
    assert.deepEqual(client.defaultClientScopes, ['basic', 'roles', 'kc-admin-api']);
    for (const [name, value] of SHAPE) {
      if (name !== 'bearerOnly') {
        assert.equal(client[name], value, name);
      }
    }
    assert.deepEqual(client.attributes, OURS.attributes);
    assert.match(
      calls[2],
      /--uusername service-account-lms-accounts --cclientid realm-management --rolename manage-users /,
    );
    for (const call of calls) {
      assert.match(call, /--no-config .*--realm master .*-r lms$/);
    }
  }
});

test('gives its own client the secret that is set now, and changes nothing else', (t) => {
  const { status, calls, sent } = run(t, { clients: [OURS] });
  assert.equal(status, 0);
  assert.deepEqual(verbs(calls), ['get', 'update', 'add-roles']);
  assert.match(calls[1], /^update clients\/client-1 --merge -f - /);
  assert.deepEqual(JSON.parse(sent), { secret: SECRET });
});

test('leaves its own client alone when the secret is the same', (t) => {
  const { status, calls } = run(t, { clients: [{ ...OURS, secret: SECRET }] });
  assert.equal(status, 0);
  assert.deepEqual(verbs(calls), ['get', 'add-roles']);
});

test('takes on a client made by hand with the guide, which has the secret that is set', (t) => {
  const { status, calls } = run(t, { clients: [byHand] });
  assert.equal(status, 0);
  assert.deepEqual(verbs(calls), ['get', 'update', 'add-roles']);
  assert.match(calls[1], /^update clients\/client-1 -s attributes\."lms\.invite-client"=true /);
});

// The same shape as ours: the reader of a SCIM bridge, for example (docs/scim.md).
test("leaves another system's service client as it is, with no new secret and no rights", (t) => {
  for (const change of [
    { secret: 'the-secret-of-that-system-99' },
    { secret: undefined },
    { secret: `${SECRET}x` },
    { secret: 'other', description: `"lms.invite-client" : "true"` },
    { secret: 'other', attributes: { 'lmsXinvite-client': 'true' } },
    { secret: 'other', attributes: { 'lms.invite-client': 'false' } },
  ]) {
    const { status, calls, log } = run(t, { clients: [{ ...byHand, ...change }] });
    assert.equal(status, 1, JSON.stringify(change));
    assert.deepEqual(verbs(calls), ['get']);
    assert.match(log, /^ERROR: SIGN_IN_ACCOUNTS_CLIENT_ID must be a new client: this one/m);
  }
});

test('says so when a client made by hand lacks the scope the admin API asks for', (t) => {
  const { status, calls, log } = run(t, {
    clients: [
      { ...byHand, defaultClientScopes: ['basic'], optionalClientScopes: ['kc-admin-api'] },
    ],
  });
  assert.equal(status, 1);
  assert.deepEqual(verbs(calls), ['get']);
  assert.match(log, /^ERROR: SIGN_IN_ACCOUNTS_CLIENT_ID must be .* kc-admin-api/m);
});

test('never touches a client that people sign in through', (t) => {
  for (const change of [
    { publicClient: true },
    { bearerOnly: true },
    { serviceAccountsEnabled: false },
    { standardFlowEnabled: true },
    { implicitFlowEnabled: true },
    { directAccessGrantsEnabled: true },
    { publicClient: undefined },
  ]) {
    const { status, calls, log } = run(t, { clients: [{ ...OURS, ...change }] });
    assert.equal(status, 1, JSON.stringify(change));
    assert.deepEqual(verbs(calls), ['get']);
    assert.match(log, /^ERROR: SIGN_IN_ACCOUNTS_CLIENT_ID must be a new client/m);
  }
});

test('refuses a client ID or secret it cannot pass on safely, before it calls Keycloak', (t) => {
  for (const [name, values] of [
    ['SIGN_IN_ACCOUNTS_CLIENT_ID', ['', 'LMS', 'a b', 'a"b', '-a', 'a/b', 'a\nb']],
    ['SIGN_IN_ACCOUNTS_CLIENT_SECRET', ['', 'short', `${'x'.repeat(30)}"`, `${'x'.repeat(30)}\n`]],
  ]) {
    for (const value of values) {
      const { status, calls, log } = run(t, { [name]: value });
      assert.equal(status, 1, JSON.stringify(value));
      assert.deepEqual(calls, []);
      assert.match(log, new RegExp(`^ERROR: ${name} must be `, 'm'));
    }
  }
});

test('makes nothing when Keycloak did not give a list of clients', (t) => {
  for (const answer of ['', 'not a list', '{"error":"unknown"}']) {
    const { status, calls } = run(t, { answer });
    assert.equal(status, 1);
    assert.deepEqual(verbs(calls), ['get']);
  }
});

test('stops at the first call that fails, so the start script tries again', (t) => {
  for (const [failing, expected] of [
    ['get', ['get']],
    ['create', ['get', 'create']],
    ['add-roles', ['get', 'create', 'add-roles']],
  ]) {
    const { status, calls } = run(t, { answer: '[ ]', FAIL_AT: failing });
    assert.notEqual(status, 0, failing);
    assert.deepEqual(verbs(calls), expected);
  }
});
