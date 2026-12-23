import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env } from 'node:process';
import { test } from 'node:test';
import { URLSearchParams } from 'node:url';
import { promisify } from 'node:util';

const script = 'scripts/smoke.sh';
const master = '/realms/master/protocol/openid-connect/token';
const signIn = '/realms/lms/protocol/openid-connect/token';
const realm = '/admin/realms/lms';
const users = `${realm}/users`;
const userPath = `${users}/new-admin-id`;
const assignRole = `${userPath}/role-mappings/realm`;
const adminRoute = '/admin/scim/tokens';
const joinGroup = `${userPath}/groups/trainers-id`;
const groupToken = `${realm}/clients/web-id/evaluate-scopes/generate-example-access-token?userId=new-admin-id`;

const bootstrap = randomUUID();
const access = randomUUID();
const role = { id: randomUUID(), name: 'lms-admin' };
const existingEnv = 'BOOTSTRAP_ADMIN_EMAIL=existing@example.test\n';

function sandbox(t) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'lms-smoke-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = (path) => join(dir, path);
  const read = (path) => (fs.existsSync(file(path)) ? fs.readFileSync(file(path), 'utf8') : '');
  fs.mkdirSync(file('scripts'));
  fs.copyFileSync(script, file(script));
  fs.writeFileSync(file('.env'), existingEnv);
  const stub = (name, script) =>
    fs.writeFileSync(file(name), '#!/bin/bash\n' + script, { mode: 0o700 });
  stub(
    'docker',
    `
    [[ $KEYCLOAK_DB == postgres ]] || exit 1
    case " $* " in
      *" up "*)
        [[ "$*" == *"--env-file /dev/null"* && "$*" == *"-f deploy/compose/smoke.yml"* ]] || exit 1
        [[ -n "$POSTGRES_PASSWORD" && -n "$KEYCLOAK_ADMIN_PASSWORD" ]] || exit 1
        printf %s "$BOOTSTRAP_ADMIN_EMAIL" > email ;;
      # The sample data step: a load needs the setting, a second load finds it, remove takes it.
      *" run "*" load "*)
        [[ "$*" == *"-e ALLOW_SAMPLE_DATA=true "* ]] || { echo "Nothing was written. Loading sample data needs ALLOW_SAMPLE_DATA=true"; exit 1; }
        if [ -f sample ]; then echo "The sample organisation is already there"; else touch sample; fi ;;
      *" run "*" remove "*) rm -f sample ;;
      *" exec "*"5eed5eed-"*) if [ -f sample ]; then echo 50; else echo 0; fi ;;
      *" exec "*) echo 4 ;;
      *" down -v --remove-orphans "*)
        echo down >> cleanup
        [[ "$FAIL_DOWN" != "$(wc -l < cleanup)" ]] ;;
      *" ps "*) exit 0 ;;
      *) exit 1 ;;
    esac
  `,
  );
  stub(
    'python3',
    '[[ $1 == scripts/__tests__/web-sign-in-test.py && -n $ADMIN_PASSWORD ]] && touch web-sign-in',
  );
  // Only the authenticated admin request advances the clock, by exactly the default budget.
  stub('date', 'if [ -f signed-in ]; then echo 1000; else echo 100; fi');
  return { dir, file, read, stub };
}

const replies = {
  '/health': [200],
  '/': [200],
  '/admin/setup': [200],
  '/ready': [200, { checks: { database: true, storage: true } }],
  '/realms/master/.well-known/openid-configuration': [200, { issuer: 'http://localhost:8080' }],
  [master]: [200, { access_token: bootstrap }],
  [users]: [201, null, { Location: `http://localhost:8080${userPath}` }],
  [realm]: [200, { browserFlow: 'LMS browser' }],
  [`${realm}/authentication/flows`]: [200, [{ alias: 'LMS browser' }]],
  [`${realm}/groups`]: [201, null, { Location: `http://localhost:8080${realm}/groups/region-id` }],
  [`${realm}/groups/region-id/children`]: [201],
  [`${realm}/group-by-path/Region/Trainers`]: [200, { id: 'trainers-id' }],
  [joinGroup]: [204],
  [`${userPath}/groups/region-id`]: [204],
  [`${realm}/clients?clientId=lms-web`]: [200, [{ id: 'web-id' }]],
  [groupToken]: [200, { groups: ['/Region/Trainers', '/Region~/Trainers'] }],
  [`${realm}/roles/lms-admin`]: [200, role],
  [assignRole]: [204],
  [`${realm}/clients`]: [201],
  [signIn]: [200, { access_token: access }],
  [adminRoute]: [200, { items: [] }],
};

async function services(t, file, reject, status) {
  const requests = new Map();
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
    }
    requests.set(req.url, { method: req.method, headers: req.headers, body });
    if (req.url === reject) {
      // Even an error body containing credentials must stay out of logs.
      res.writeHead(status).end(JSON.stringify({ error: bootstrap, detail: access }));
      return;
    }
    if (req.url === adminRoute) {
      if (req.headers.authorization !== 'Bearer ' + access) {
        res.writeHead(401).end();
        return;
      }
      fs.writeFileSync(file('signed-in'), '');
    }
    const [code, data, headers] = replies[req.url] ?? [404];
    res.writeHead(code, headers).end(JSON.stringify(data));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { requests, port: server.address().port };
}

// Run the whole script with real curl and jq. Route all three localhost services to one stub.
async function smoke(t, { budget, reject, status, failDown } = {}) {
  const { dir, file, read, stub } = sandbox(t);
  const { requests, port } = await services(t, file, reject, status);
  stub('curl', `PATH="$ORIGINAL_PATH" exec curl -q --connect-to ::127.0.0.1:${port} "$@"`);
  // Tracing and an inherited proxy must not expose credentials.
  const result = await promisify(execFile)('bash', ['-x', script], {
    cwd: dir,
    env: {
      PATH: dir + ':' + env.PATH,
      ORIGINAL_PATH: env.PATH,
      http_proxy: 'http://127.0.0.1:1',
      FAIL_DOWN: failDown,
      INSTALL_BUDGET_SECONDS: budget,
      GITHUB_STEP_SUMMARY: file('summary'),
    },
  }).catch((error) => error);
  const summary = read('summary');
  const output = result.stdout + result.stderr;
  const form = (url) => new URLSearchParams(requests.get(url)?.body);
  const user = JSON.parse(requests.get(users)?.body ?? 'null');
  const passwords = [master, signIn].map((url) => form(url).get('password'));
  const secrets = [bootstrap, access, user?.credentials[0].value, ...passwords];
  assert.ok(!secrets.some((s) => s && (output + summary).includes(s)), 'leaked a credential');
  assert.equal(read('cleanup'), 'down\ndown\n');
  assert.equal(read('.env'), existingEnv);
  return { code: result.code ?? 0, output, summary, requests, form, user, email: read('email') };
}

test('the install includes creating the verified first admin and using their token on an IT admin route', async (t) => {
  const { code, output, summary, requests, form, email, user } = await smoke(t);
  assert.equal(code, 0);
  assert.match(output, /Fresh install ready in 15m 00s \(budget 900s\)/);
  assert.match(summary, /15m 00s from nothing to every check passing \(budget 900s\)/);
  assert.match(email, /@example\.test$/);
  assert.equal(form(master).get('client_id'), 'admin-cli');
  assert.equal(form(master).get('grant_type'), 'password');
  assert.equal(form(master).get('username'), 'admin');
  assert.ok(form(master).get('password'));
  for (const path of [users, assignRole, `${realm}/clients`]) {
    assert.equal(requests.get(path).method, 'POST');
    assert.ok(requests.get(path).headers.authorization === 'Bearer ' + bootstrap);
  }
  assert.equal(user.email, email);
  assert.ok(user.enabled && user.emailVerified && user.firstName && user.lastName);
  const [password] = user.credentials;
  assert.equal(password.type, 'password');
  assert.equal(password.temporary, false);
  assert.ok(password.value && password.value !== form(master).get('password'));
  assert.deepEqual(JSON.parse(requests.get(assignRole).body), [role]);
  const client = JSON.parse(requests.get(`${realm}/clients`).body);
  assert.notEqual(client.clientId, 'lms-web');
  assert.equal(client.directAccessGrantsEnabled, true);
  const mapper = client.protocolMappers.find((m) => m.protocolMapper === 'oidc-audience-mapper');
  assert.equal(mapper.config['included.client.audience'], 'lms-web');
  assert.equal(mapper.config['access.token.claim'], 'true');
  assert.equal(form(signIn).get('grant_type'), 'password');
  assert.equal(form(signIn).get('client_id'), client.clientId);
  assert.equal(form(signIn).get('username'), user.username);
  assert.ok(form(signIn).get('password') === password.value);
  assert.match(form(signIn).get('scope'), /\bemail\b/);
  assert.equal(requests.get(adminRoute).method, 'GET');
  assert.equal(requests.get(adminRoute).headers.host, 'localhost:4000');
});

test('time spent signing in can put the install over budget', async (t) => {
  const { code, output, summary } = await smoke(t, { budget: '899' });
  assert.equal(code, 1);
  assert.match(output, /over the 899s budget/);
  assert.match(summary, /15m 00s/);
});

test('refuses to start if a previous install could not be removed', async (t) => {
  const { code, requests, email } = await smoke(t, { failDown: '1' });
  assert.equal(code, 1);
  assert.equal(email, '');
  assert.equal(requests.size, 0);
});

test('fails if teardown cannot remove the disposable admin and client', async (t) => {
  const { code, output, requests } = await smoke(t, { failDown: '2' });
  assert.ok(requests.has(adminRoute));
  assert.equal(code, 1);
  assert.doesNotMatch(output, /Smoke test passed/);
});

for (const [reject, status] of [
  [master, 401],
  [users, 201], // No Location
  [users, 409],
  [realm, 404],
  [`${realm}/authentication/flows`, 403],
  [joinGroup, 404],
  [groupToken, 200], // No groups claim
  [`${realm}/roles/lms-admin`, 404],
  [assignRole, 403],
  [assignRole, 302],
  [`${realm}/clients`, 403],
  [signIn, 200], // No access_token
  [signIn, 401],
  [adminRoute, 403],
  [adminRoute, 204],
  [adminRoute, 302],
]) {
  test(`fails before reporting install time on ${reject} returning ${status}`, async (t) => {
    const { code, summary, requests } = await smoke(t, { reject, status });
    assert.ok(requests.has(reject));
    assert.equal(code, 1);
    assert.equal(summary, '');
    if (reject !== adminRoute) {
      assert.ok(!requests.has(adminRoute));
    }
  });
}
