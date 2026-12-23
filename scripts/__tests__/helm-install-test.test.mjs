import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env } from 'node:process';
import { test } from 'node:test';

const api = 'registry.test:5000/lms/api:build-1';
const web = 'lms/web:build-2';
const script = 'scripts/__tests__/helm-install-test.sh';

function pod(component, failure) {
  return {
    metadata: {
      name: 'open-lms-' + component,
      labels: { 'app.kubernetes.io/component': component },
    },
    spec: {
      automountServiceAccountToken: false,
      securityContext: {
        runAsNonRoot: true,
        runAsUser: 1000,
        runAsGroup: 1000,
        fsGroup: 1000,
        seccompProfile: { type: 'RuntimeDefault' },
      },
      containers: [
        {
          name: component,
          securityContext: {
            readOnlyRootFilesystem: failure !== 'writable',
            allowPrivilegeEscalation: false,
            capabilities: { drop: ['ALL'] },
          },
        },
      ],
    },
    status: {
      phase: component === 'migrate' ? 'Succeeded' : 'Running',
      conditions: [{ type: 'Ready', status: failure === 'unready' ? 'False' : 'True' }],
      containerStatuses: [
        { ready: component !== 'migrate', restartCount: failure === 'restart' ? 1 : 0 },
      ],
    },
  };
}

// Run the actual shell checks and jq filters. Stand in only for the container and cluster CLIs.
function run(t, failure = '') {
  const dir = mkdtempSync(join(tmpdir(), 'helm-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const read = (name) => readFileSync(join(dir, name), 'utf8');
  const stub = (name, body) =>
    writeFileSync(
      join(dir, name),
      '#!/bin/bash\nset -eu\necho "' + name + ' $*" >> "$D/calls"\n' + body,
      { mode: 0o700 },
    );
  const items = ['api', 'api', 'web', 'web'].map((name, i) => {
    const item = pod(name, i === 0 ? failure : '');
    item.metadata.name += '-' + i;
    return item;
  });
  writeFileSync(join(dir, 'pods'), JSON.stringify({ items }));
  const migration = pod('migrate', failure === 'unsafe job' ? 'writable' : '');
  if (failure === 'migration') migration.status.phase = 'Failed';
  writeFileSync(join(dir, 'event'), JSON.stringify({ type: 'MODIFIED', object: migration }));
  stub('docker', 'exit 0');
  stub('sleep', 'exec /bin/sleep 0.05');
  stub(
    'kind',
    `
    if [[ "$1" == create ]]; then echo info > "$D/level"; fi
    if [[ "$1" == delete && "$FAIL" == cleanup ]]; then exit 1; fi
  `,
  );
  stub(
    'helm',
    `
    case "$1" in
      install) while [[ "$1" != -f ]]; do shift; done; cp "$2" "$D/values" ;;
      upgrade) [[ "$FAIL" == rollout ]] || echo debug > "$D/level" ;;
      rollback) [[ "$FAIL" == rollback ]] || echo info > "$D/level" ;;
      uninstall) touch "$D/uninstalled" ;;
      *) exit 2 ;;
    esac
  `,
  );
  stub(
    'kubectl',
    `
    if [[ "$1" == -n ]]; then shift 2; fi
    case "$*" in
      "create secret generic open-lms-secrets "*) file=\${!#}; cp "\${file#*=}" "$D/api.env" ;;
      "create secret generic fixtures "*) file=\${!#}; cp "\${file#*=}" "$D/fixtures.env" ;;
      "create secret generic realm "*) file=\${!#}; cp "\${file#*=}" "$D/realm" ;;
      create*|apply*|wait*|rollout*|patch*) ;;
      "get pods "*--watch*) cat "$D/event" ;;
      "get pods "*"-o json") cat "$D/pods" ;;
      "get pods "*"-o wide") echo pod-state ;;
      "get svc open-lms-api "*) echo 10.96.0.10 ;;
      "get "*"-o name")
        if [[ -f "$D/uninstalled" && "$FAIL" == leak ]]; then echo configmap/open-lms-api; fi ;;
      logs*) echo recent-logs; cat "$D/api.env" "$D/fixtures.env"
        if [[ -f "$D/password" ]]; then echo "$TOKEN"; cat "$D/password"; echo; fi ;;
      *" printenv LOG_LEVEL") cat "$D/level" ;;
      *" psql "*)
        if [[ "$*" == *INSERT* ]]; then touch "$D/row"; echo row-id
        elif [[ -f "$D/row" && "$FAIL" != lost ]]; then echo row-id; fi ;;
      "exec denied "*)
        case "$FAIL" in
          allowed) echo '200 1' ;;
          dns) exit 6 ;;
          stalled) echo '000 1'; exit 28 ;;
          *) echo '000 0'; exit 28 ;;
        esac ;;
      *" curl "*)
        case "$*" in
          *openid-connect/token*) cat > "$D/password"; printf '{"access_token":"%s"}' "$TOKEN" ;;
          *"/me"*'@-'*|*'@-'*"/me"*) grep -qx "Authorization: Bearer $TOKEN"; if [[ "$FAIL" == authenticated ]]; then echo 401; else echo 200; fi ;;
          *"/me"*) if [[ "$FAIL" == anonymous ]]; then echo 200; else echo 401; fi ;;
          *"/ready"*) printf '{"ready":true,"checks":{"database":%s,"storage":%s}}' \
            "$([[ "$FAIL" == database ]] && echo false || echo true)" \
            "$([[ "$FAIL" == storage ]] && echo false || echo true)"; echo; echo 200 ;;
          *"4000/health"*)
            # The Service refuses connections at first, as it does before the node routes it.
            if [[ "$FAIL" == refused || ! -f "$D/routed" ]]; then touch "$D/routed"; exit 7; fi
            echo 200 ;;
          *"3000/"*) if [[ "$FAIL" == web ]]; then echo 302; else echo 200; fi ;;
          *) echo 200 ;;
        esac ;;
      *) echo "unexpected kubectl command" >&2; exit 2 ;;
    esac
  `,
  );
  const result = spawnSync('bash', ['-x', script], {
    env: {
      PATH: dir + ':' + env.PATH,
      D: dir,
      FAIL: failure,
      TOKEN: 'fixture-token',
      API_IMAGE: api,
      WEB_IMAGE: web,
    },
    encoding: 'utf8',
    timeout: 60000,
  });
  const output = result.stdout + result.stderr;
  assert.equal(result.status, failure ? 1 : 0, output);
  const calls = read('calls');
  assert.match(calls, /kind delete cluster/);
  const secret = read('api.env');
  const dbPassword = secret.match(/postgresql?:\/\/lms:([a-f0-9]+)@/)[1];
  const userPassword = JSON.parse(read('realm')).users[0].credentials[0].value;
  const adminPassword = read('fixtures.env').match(/KC_BOOTSTRAP_ADMIN_PASSWORD=(.+)/)[1];
  const credentials = [dbPassword, adminPassword, userPassword, 'fixture-token'];
  assert.equal(new Set(credentials).size, credentials.length);
  assert.ok(!credentials.some((s) => (calls + output).includes(s)), 'leaked a credential');
  if (failure && failure !== 'cleanup') {
    assert.match(output, /pod-state/);
    assert.match(output, /recent-logs/);
  }
  return { calls, read, secret, dir };
}

test('installs both local images, signs in with a disposable client, upgrades, rolls back and uninstalls', (t) => {
  const { calls, read, secret, dir } = run(t);
  assert.match(calls, /docker build .*api\.Dockerfile/);
  assert.match(calls, /docker build .*next\.Dockerfile .*APP=web/);
  assert.ok(calls.includes('kind load docker-image ' + api + ' ' + web));
  const releases = calls.split('\n').filter((line) => line.startsWith('helm '));
  assert.deepEqual(
    releases.map((line) => line.split(' ')[1]),
    ['install', 'upgrade', 'rollback', 'uninstall'],
  );
  for (const url of [
    'open-lms-api:4000/health',
    'open-lms-api:4000/ready',
    'open-lms-web:3000/health',
    'open-lms-web:3000/',
  ]) {
    assert.ok(
      calls.split('\n').some((line) => line.endsWith('http://' + url)),
      url,
    );
  }
  assert.ok(releases.every((line) => line.includes('--wait')));
  const realm = JSON.parse(read('realm'));
  const user = realm.users[0];
  assert.ok(secret.includes('BOOTSTRAP_ADMIN_EMAIL=' + user.email));
  assert.ok(user.emailVerified && read('password') === user.credentials[0].value);
  assert.ok(
    realm.clients.some(
      (c) =>
        c.clientId !== 'lms-web' &&
        c.directAccessGrantsEnabled &&
        c.protocolMappers.some((m) => m.config['included.client.audience'] === 'lms-web'),
    ),
  );
  const values = JSON.parse(read('values'));
  assert.equal(values.existingSecret, 'open-lms-secrets');
  assert.equal(values.networkPolicy.enabled, true);
  for (const [app, image] of [
    [values.api, api],
    [values.web, web],
  ]) {
    assert.equal(app.image.repository + ':' + app.image.tag, image);
  }
  if (spawnSync('helm', ['version'], { stdio: 'ignore' }).status === 0) {
    execFileSync(
      'helm',
      ['template', 'open-lms', 'deploy/helm/open-lms', '-f', join(dir, 'values')],
      { stdio: ['ignore', 'ignore', 'inherit'], timeout: 15000 },
    );
  }
});

for (const failure of [
  'migration',
  'unsafe job',
  'restart',
  'unready',
  'writable',
  'database',
  'storage',
  'refused',
  'web',
  'anonymous',
  'authenticated',
  'allowed',
  'dns',
  'stalled',
  'rollout',
  'lost',
  'rollback',
  'leak',
  'cleanup',
]) {
  test('fails closed and cleans up on ' + failure, (t) => run(t, failure));
}
