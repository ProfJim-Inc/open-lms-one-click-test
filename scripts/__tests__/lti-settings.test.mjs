import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(path, 'utf8');
const CHART = 'deploy/helm/open-lms';
const MODE = 'CONTEXT_INSTALL_MODE';
// Allows http tool addresses, for a developer's own machine. A deployment must not offer it.
const DEVELOPMENT = 'LTI_ALLOW_HTTP_TOOLS';

// The names come from the code, so a new setting fails here until the deploy files pass it on.
const inCode = new Set(
  [...read('apps/api/src/lti/settings.ts').matchAll(/env\.([A-Z_]+)/g)].map((found) => found[1]),
);
const lti = [...inCode].filter((name) => name !== DEVELOPMENT);
const all = [...lti, MODE];
const secret = lti.filter((name) => name.includes('ENCRYPTION_KEY'));
const open = all.filter((name) => !secret.includes(name));

const config = JSON.parse(read(`${CHART}/values.schema.json`)).properties.config;

test('the API has LTI settings, two of them secret, and one for development', () => {
  assert.ok(inCode.has(DEVELOPMENT));
  assert.equal(secret.length, 2);
  assert.ok(lti.length > secret.length);
});

test('Compose passes every LTI setting to the API only, off unless .env sets it', () => {
  const compose = read('deploy/compose/docker-compose.yml');
  const api = compose.slice(compose.indexOf('\n  api:\n'), compose.indexOf('\n  web:\n'));
  for (const name of lti) {
    assert.ok(api.includes(`\n      ${name}: \${${name}:-}\n`), name);
    assert.equal(compose.split(`\n      ${name}: `).length, 2, `${name} is set once`);
  }
  assert.ok(api.includes(`\n      ${MODE}: \${${MODE}:-internal-only}\n`));
  assert.ok(!compose.includes(DEVELOPMENT));
});

test('the chart shows the LTI settings under config, off, and keeps the keys out', () => {
  const values = read(`${CHART}/values.yaml`);
  const shown = values.slice(values.indexOf('\nconfig:\n'), values.indexOf('\ntopologySpread'));
  for (const name of open) {
    assert.match(shown, new RegExp(`^  # ${name}: `, 'm'), name);
    assert.ok(config.properties[name], name);
  }
  for (const name of all) {
    assert.doesNotMatch(values, new RegExp(`^\\s*${name}:`, 'm'), name);
  }
  for (const name of secret) {
    assert.ok(!values.includes(`${name}:`), `${name} belongs in the API Secret`);
    assert.match(values.slice(0, values.indexOf('\nexistingSecret:')), new RegExp(`${name}\\b`));
    assert.equal(config.properties[name], undefined, name);
  }
  assert.equal(config.properties[DEVELOPMENT], undefined);
});

const SHAPES = {
  LMS_PUBLIC_URL: {
    fine: [
      '',
      'https://lms.example.org',
      'https://lms.example.org:8443/api',
      'http://localhost:4000',
    ],
    refused: [
      'lms.example.org',
      'http://lms.example.org',
      'https://u:p@lms.example.org',
      'https://lms.example.org:65536',
    ],
  },
  LTI_FRAME_ANCESTORS: {
    fine: ['', 'https://learn.example.org', 'https://a.example.org, http://localhost:3000'],
    refused: [
      'learn.example.org',
      'https://learn.example.org/',
      'https://a.example.org;x',
      'https://a.example.org:65536',
    ],
  },
};
for (const [name, { fine, refused }] of Object.entries(SHAPES)) {
  test(`the chart takes ${name} the way the API reads it`, () => {
    const pattern = new RegExp(config.properties[name].pattern);
    for (const value of fine) {
      assert.match(value, pattern);
    }
    for (const value of refused) {
      assert.doesNotMatch(value, pattern);
    }
  });
}

test('the docs name every LTI setting and are linked from where settings are given', () => {
  const guide = read('docs/deploy.md');
  const start = guide.indexOf('\n## Learning tools (LTI)\n');
  assert.ok(start > 0, 'a "Learning tools (LTI)" section in docs/deploy.md');
  const section = guide.slice(start, guide.indexOf('\n## ', start + 1));
  for (const name of all) {
    assert.match(section, new RegExp(`^\\| \`${name}\` `, 'm'), name);
    assert.match(read('.env.example'), new RegExp(`^(# )?${name}=`, 'm'), name);
  }
  assert.ok(guide.slice(0, start).includes('](#learning-tools-lti)'));
  assert.ok(read('deploy/helm/README.md').includes('docs/deploy.md#learning-tools-lti)'));
});

const helm = spawnSync('helm', ['version'], { stdio: 'ignore' }).status === 0;
const skip = helm ? false : 'helm is not installed';

function template(values) {
  const sets = Object.entries(values).flatMap(([name, value]) => [
    '--set-string',
    `config.${name}=${value}`,
  ]);
  return spawnSync('helm', ['template', 'open-lms', CHART, ...sets], {
    encoding: 'utf8',
    timeout: 15000,
  });
}

test('the chart renders no LTI setting by default', { skip }, () => {
  const result = template({});
  assert.equal(result.status, 0, result.stderr);
  for (const name of all) {
    assert.ok(!result.stdout.includes(name), name);
  }
});

test('the chart gives the LTI settings to the API and none to the web app', { skip }, () => {
  const given = {
    LMS_PUBLIC_URL: 'https://lms.example.org',
    LTI_FRAME_ANCESTORS: 'https://learn.example.org',
    [MODE]: 'connected',
  };
  const result = template(given);
  assert.equal(result.status, 0, result.stderr);
  const maps = result.stdout.split(/^---$/m).filter((part) => /^kind: ConfigMap$/m.test(part));
  const of = (component) => maps.find((part) => part.includes(`name: open-lms-${component}\n`));
  for (const name of Object.keys(given)) {
    assert.ok(of('api').includes(`${name}: `), name);
    assert.ok(!of('web').includes(name), name);
  }
});

test('the chart refuses an LTI key under config', { skip }, () => {
  for (const name of secret) {
    const result = template({ [name]: 'x' });
    assert.notEqual(result.status, 0, name);
    assert.match(result.stderr, /config/);
  }
});
