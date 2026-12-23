// The guides give the password reset its settings on every platform, and say what the scripts do.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const NAMES = ['SMTP_HOST', 'SMTP_PORT', 'MAIL_FROM', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_SECURE'];
const read = (path) => readFileSync(path, 'utf8');

function sectionOf(path, title) {
  const guide = read(path);
  const start = guide.indexOf(`\n## ${title}\n`);
  assert.ok(start > 0, `"${title}" in ${path}`);
  return guide.slice(start, guide.indexOf('\n## ', start + 1));
}
const guide = () => sectionOf('docs/deploy.md', 'Forgotten passwords');
const chart = () => sectionOf('deploy/helm/README.md', 'Forgotten passwords');

function rowFor(section, platform) {
  const row = section.split('\n').find((line) => line.startsWith('|') && line.includes(platform));
  assert.ok(row, `a row for ${platform}`);
  return row;
}

test('the guide says where every platform sets the mail server for Keycloak', () => {
  assert.match(rowFor(guide(), 'Compose'), /root `\.env`.*`keycloak`/);
  for (const platform of ['Coolify', 'Dokploy']) {
    assert.match(rowFor(guide(), platform), /environment variables.*`api`.*`auth`/i);
  }
  for (const platform of ['Render', 'Railway', 'CapRover']) {
    assert.match(rowFor(guide(), platform), /`auth`.*secret value/);
  }
  assert.ok(rowFor(guide(), 'Helm').includes('../deploy/helm/README.md#forgotten-passwords'));
});

test('on Kubernetes, Keycloak gets every setting, and the password from a Secret', () => {
  for (const name of NAMES.filter((name) => name !== 'SMTP_SECURE')) {
    assert.match(chart(), new RegExp(`name: ${name}\\b`), name);
  }
  assert.match(chart(), /name: SMTP_PASSWORD\n\s+valueFrom:\n?\s*\{? ?secretKeyRef/);
  assert.doesNotMatch(chart(), /name: SMTP_PASSWORD,? *(\n\s+)?value:/);
});

test('.env.example says that the mail settings also turn the reset on', () => {
  assert.ok(read('.env.example').includes('"Forgotten passwords" in docs/deploy.md'));
});

test('the guide gives the same numbers as the script', () => {
  const script = read('deploy/keycloak/apply-password-reset.sh');
  const number = (name) => Number(new RegExp(`^${name}=(\\d+)$`, 'm').exec(script)[1]);
  assert.ok(guide().includes(`${number('LINK_SECONDS') / 60} minutes`));
  assert.ok(guide().includes(`at least ${number('SHORTEST_PASSWORD')} characters`));
});

test('the guide quotes the log lines as the scripts write them', () => {
  const start = read('deploy/docker/keycloak-start.sh');
  assert.match(start, /apply apply-password-reset\.sh 'LMS password reset'/);
  for (const said of [
    'turned on',
    'turned off',
    'left alone: it was set up by hand',
    'left alone: an administrator turned it off',
  ]) {
    assert.ok(read('deploy/keycloak/apply-password-reset.sh').includes(`'${said}'`), said);
    assert.ok(guide().includes(`LMS password reset ${said}.`), said);
  }
});

test('the guide names the address to limit at the proxy, and the proxy lets it through', () => {
  const address = '/realms/lms/login-actions/reset-credentials';
  assert.ok(guide().includes(`\`${address}\``));
  assert.match(read('deploy/compose/Caddyfile'), /@public path .*\/realms\/lms\/\*/);
});

test('the guide covers the people a reset is refused to, and how to stop it', () => {
  for (const title of [
    'Who can use it',
    'Admins without a one-time code',
    'A reset you set up by hand',
    'Turn it off',
  ]) {
    assert.ok(guide().includes(`\n### ${title}\n`), title);
  }
});
