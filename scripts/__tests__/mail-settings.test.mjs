import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(path, 'utf8');
const CODE = 'apps/api/src/mail/settings.ts';
const CHART = 'deploy/helm/open-lms';
const WEB = 'LMS_WEB_URL';

// The names come from the code, so a renamed setting fails here until the deploy files follow.
function listOf(name) {
  const list = read(CODE).match(new RegExp(`const ${name} = \\[([^\\]]*)\\]`));
  assert.ok(list, `${name} in ${CODE}`);
  return [...list[1].matchAll(/'([A-Z_]+)'/g)].map((found) => found[1]);
}

const needed = listOf('NEEDED');
const all = [...needed, ...listOf('OPTIONAL')];
const isSecret = (name) => name.includes('PASSWORD');
const open = all.filter((name) => !isSecret(name));
const secret = all.filter(isSecret);

test('the API has mail settings, and one of them is a secret', () => {
  assert.ok(needed.length > 0);
  assert.ok(open.length > needed.length);
  assert.equal(secret.length, 1);
});

test('.env.example shows every mail setting, commented out, so mail starts off', () => {
  const example = read('.env.example');
  for (const name of all) {
    assert.match(example, new RegExp(`^# ${name}=`, 'm'), name);
    assert.doesNotMatch(example, new RegExp(`^${name}=`, 'm'), name);
  }
  assert.ok(example.includes('"Email (invites)" in docs/deploy.md'));
});

test('Compose passes every mail setting to the API and Keycloak, empty unless .env sets it', () => {
  const compose = read('deploy/compose/docker-compose.yml');
  const api = compose.slice(compose.indexOf('\n  api:\n'), compose.indexOf('\n  web:\n'));
  assert.ok(api.includes('api.Dockerfile'));
  const keycloak = compose.slice(compose.indexOf('\n  keycloak:\n'), compose.indexOf('\n  api:\n'));
  assert.ok(keycloak.includes('keycloak-start.sh'));
  for (const name of all) {
    for (const service of [api, keycloak]) {
      assert.ok(service.includes(`\n      ${name}: \${${name}:-}\n`), name);
    }
    assert.equal(compose.split(`\n      ${name}: `).length, 3, `${name} is set twice`);
  }
});

test('the chart shows the mail settings under config, off, and keeps the password out', () => {
  const values = read(`${CHART}/values.yaml`);
  const config = values.slice(values.indexOf('\nconfig:\n'), values.indexOf('\ntopologySpread'));
  for (const name of open) {
    assert.match(config, new RegExp(`^  # ${name}: `, 'm'), name);
  }
  for (const name of all) {
    assert.doesNotMatch(values, new RegExp(`^\\s*${name}:`, 'm'), name);
  }
  for (const name of secret) {
    assert.ok(!values.includes(`${name}:`), `${name} belongs in the API Secret`);
    assert.match(values.slice(0, values.indexOf('\nexistingSecret:')), new RegExp(name));
  }
});

test('the chart schema takes the mail settings, refuses the password and half a set', () => {
  const config = JSON.parse(read(`${CHART}/values.schema.json`)).properties.config;
  assert.equal(config.additionalProperties, false);
  for (const name of open) {
    assert.ok(config.properties[name], name);
  }
  for (const name of secret) {
    assert.equal(config.properties[name], undefined, name);
  }
  const asked = config.if.anyOf.map((rule) => rule.required).flat();
  assert.deepEqual(asked.toSorted(), open.toSorted());
  assert.deepEqual(config.then.required.toSorted(), [...needed, WEB].toSorted());
});

test('the docs name every mail setting and are linked from where settings are given', () => {
  const guide = read('docs/deploy.md');
  const start = guide.indexOf('\n## Email (invites)\n');
  assert.ok(start > 0, 'an "Email (invites)" section in docs/deploy.md');
  const section = guide.slice(start, guide.indexOf('\n## ', start + 1));
  for (const name of [...all, WEB]) {
    assert.match(section, new RegExp(`^\\| \`${name}\` `, 'm'), name);
  }
  assert.ok(guide.slice(0, start).includes('](#email-invites)'));
  assert.ok(read('deploy/helm/README.md').includes('docs/deploy.md#email-invites)'));
});

test('.env.example sets the web address once, so a later empty line cannot undo it', () => {
  const lines = read('.env.example').match(new RegExp(`^${WEB}=.*$`, 'gm'));
  assert.deepEqual(lines, [`${WEB}=http://localhost:3000`]);
});

test('the chart schema takes the web address the way the API reads it', () => {
  const schema = JSON.parse(read(`${CHART}/values.schema.json`));
  const rule = schema.properties.config.properties[WEB];
  assert.deepEqual(rule, { $ref: '#/definitions/optionalWebAddress' });
  const shapes = schema.definitions.optionalWebAddress.anyOf;
  const bare = new RegExp(shapes.find((shape) => shape.description?.includes('bare')).pattern);
  const url = new RegExp(schema.definitions.httpUrl.pattern);
  const takes = (value) => value === '' || bare.test(value) || url.test(value);
  for (const value of ['', 'lms.example.org', 'lms.example.org:8443', 'https://lms.example.org']) {
    assert.ok(takes(value), value);
  }
  for (const value of ['ftp://lms.example.org', 'lms example', 'https://u:p@lms.example.org']) {
    assert.ok(!takes(value), value);
  }
});

const helm = spawnSync('helm', ['version'], { stdio: 'ignore' }).status === 0;
const skip = helm ? false : 'helm is not installed';
const EXAMPLE = {
  SMTP_HOST: 'smtp.example.org',
  SMTP_PORT: '587',
  MAIL_FROM: 'no-reply@example.org',
  [WEB]: 'https://lms.example.org',
};

function template(config) {
  const sets = Object.entries(config).flatMap(([name, value]) => [
    '--set-string',
    `config.${name}=${value}`,
  ]);
  return spawnSync('helm', ['template', 'open-lms', CHART, ...sets], {
    encoding: 'utf8',
    timeout: 15000,
  });
}

function configMapOf(rendered, component) {
  const found = rendered
    .split(/^---$/m)
    .find(
      (part) => /^kind: ConfigMap$/m.test(part) && part.includes(`name: open-lms-${component}\n`),
    );
  assert.ok(found, `the ${component} ConfigMap`);
  return found;
}

test('the chart renders no mail setting by default', { skip }, () => {
  const result = template({});
  assert.equal(result.status, 0, result.stderr);
  for (const name of all) {
    assert.ok(!result.stdout.includes(name), name);
  }
});

test(
  'the chart gives a full set of mail settings to the API and none to the web app',
  { skip },
  () => {
    assert.deepEqual(Object.keys(EXAMPLE).toSorted(), [...needed, WEB].toSorted());
    const result = template(EXAMPLE);
    assert.equal(result.status, 0, result.stderr);
    for (const name of needed) {
      assert.ok(configMapOf(result.stdout, 'api').includes(`${name}: `), name);
      assert.ok(!configMapOf(result.stdout, 'web').includes(name), name);
    }
  },
);

// Helm's schema checkers word a refusal differently; each names the part of the values.
function assertRefused(result) {
  assert.notEqual(result.status, 0, result.stdout);
  assert.match(result.stderr, /config/);
}

for (const missing of Object.keys(EXAMPLE)) {
  test(`the chart refuses mail settings without ${missing}`, { skip }, () => {
    const rest = Object.entries(EXAMPLE).filter(([name]) => name !== missing);
    assertRefused(template(Object.fromEntries(rest)));
  });
}

test('the chart refuses the mail password under config', { skip }, () => {
  assertRefused(template({ ...EXAMPLE, [secret[0]]: 'x' }));
});

function templateWith(sets) {
  const flags = Object.entries(sets).flatMap(([name, value]) => [
    '--set-string',
    `${name}=${value}`,
  ]);
  return spawnSync('helm', ['template', 'open-lms', CHART, ...flags], {
    encoding: 'utf8',
    timeout: 15000,
  });
}

test('the chart tells the API the public address the web app has', { skip }, () => {
  const result = templateWith({ webUrl: 'https://lms.example.org' });
  assert.equal(result.status, 0, result.stderr);
  for (const component of ['api', 'web']) {
    assert.match(
      configMapOf(result.stdout, component),
      /^\s*LMS_WEB_URL: "?https:\/\/lms\.example\.org"?$/m,
    );
  }
});

test('an address given to the API itself wins over the web app’s', { skip }, () => {
  const result = templateWith({
    webUrl: 'https://lms.example.org',
    'config.LMS_WEB_URL': 'https://learn.example.org',
  });
  assert.equal(result.status, 0, result.stderr);
  const api = configMapOf(result.stdout, 'api');
  assert.match(api, /^\s*LMS_WEB_URL: "?https:\/\/learn\.example\.org"?$/m);
  assert.equal(api.split('LMS_WEB_URL:').length, 2, 'set once');
});

test('the chart gives the API no web address when it knows none', { skip }, () => {
  const result = templateWith({});
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!configMapOf(result.stdout, 'api').includes('LMS_WEB_URL'));
});
