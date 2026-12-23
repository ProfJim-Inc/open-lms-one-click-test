import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(path, 'utf8');
const CODE = 'apps/api/src/sign-in-accounts/settings.ts';
const SPEC = 'docs/architecture/invite-sign-in-accounts.md';

// The names come from the code, so a renamed setting fails here until the deploy files follow.
const all = [...new Set(read(CODE).match(/'SIGN_IN_ACCOUNTS_[A-Z_]+'/g))].map((name) =>
  name.slice(1, -1),
);
const isSecret = (name) => name.endsWith('_SECRET');

test('the API has five settings for making sign-in accounts, and one of them is a secret', () => {
  assert.equal(all.length, 5);
  assert.equal(all.filter(isSecret).length, 1);
});

// Keycloak makes the client from the two that name it, so it gets those and no others.
const forKeycloak = (name) => /_CLIENT_(ID|SECRET)$/.test(name);

test('Compose passes every one to the API, and the client to Keycloak, empty unless .env sets it', () => {
  const compose = read('deploy/compose/docker-compose.yml');
  const api = compose.slice(compose.indexOf('\n  api:\n'), compose.indexOf('\n  web:\n'));
  assert.ok(api.includes('api.Dockerfile'));
  const keycloak = compose.slice(compose.indexOf('\n  keycloak:\n'), compose.indexOf('\n  api:\n'));
  assert.ok(keycloak.includes('keycloak-start.sh'));
  for (const name of all) {
    assert.ok(api.includes(`\n      ${name}: \${${name}:-}\n`), name);
    const line = `\n      ${name}: \${${name}:-}\n`;
    assert.equal(keycloak.includes(line), forKeycloak(name), name);
    assert.equal(compose.split(`\n      ${name}: `).length, forKeycloak(name) ? 3 : 2, name);
  }
});

function sectionOf(guide, heading) {
  const start = guide.indexOf(`\n${heading}\n`);
  assert.ok(start > 0, `"${heading}" in the guide`);
  const level = heading.split(' ')[0];
  const next = guide.slice(start + 1).search(new RegExp(`\\n#{1,${level.length}} `));
  return next < 0 ? guide.slice(start) : guide.slice(start, start + 1 + next);
}

test('the deploy guide names every setting where accounts for other people are explained', () => {
  const guide = read('docs/deploy.md');
  const accounts = sectionOf(guide, '### Accounts for other people');
  const section = sectionOf(guide, '#### Accounts made by an invite');
  assert.ok(accounts.includes(section), 'under "Accounts for other people"');
  for (const name of all) {
    assert.match(section, new RegExp(`^\\| \`${name}\` `, 'm'), name);
  }
  assert.ok(section.includes(`](architecture/${SPEC.split('/').pop()})`), 'a link to the spec');
  assert.ok(accounts.includes('bash scripts/first-admin.sh person@example.org'), 'by hand stays');
});

test('the spec names every setting, and no secret is given a value anywhere', () => {
  const spec = read(SPEC);
  for (const name of all) {
    assert.match(spec, new RegExp(`^\\| \`${name}\` `, 'm'), name);
  }
  for (const file of [SPEC, 'docs/deploy.md', 'deploy/compose/docker-compose.yml']) {
    for (const name of all.filter(isSecret)) {
      // `${NAME:-}` in Compose is the empty default, not a value.
      const valued = new RegExp(`${name}[=:] *[^\\s$<\`|-]`);
      assert.ok(!valued.test(read(file)), `${name} is given a value in ${file}`);
    }
  }
});

// An invite can use an account that was there before it, and a new one may have a password.
test('the guide never tells an operator to delete an account without checking whose it is', () => {
  const section = sectionOf(read('docs/deploy.md'), '#### Accounts made by an invite');
  const note = section.slice(section.indexOf('- **A cancelled invite**'));
  assert.ok(note.startsWith('- **A cancelled invite**'), 'a note about a cancelled invite');
  assert.doesNotMatch(section, /Delete it under/);
  for (const check of ['made for this invite', '**Credentials**', 'never signed in', 'keep it']) {
    assert.ok(note.includes(check), check);
  }
});

// Without this scope every account call answers 401 from Keycloak 26.8.2 on.
test('the guide has the client scope step, between saving the client and its role', () => {
  const section = sectionOf(read('docs/deploy.md'), '#### Accounts made by an invite');
  const at = (text) => {
    assert.ok(section.includes(text), text);
    return section.indexOf(text);
  };
  const step = at('**Client scopes**');
  assert.ok(at('Save without a redirect address') < step, 'after the client is saved');
  assert.ok(step < at('**Service accounts roles → Assign role**'), 'before the role');
  const text = section.slice(step, at('**Service accounts roles → Assign role**'));
  for (const part of ['**Add client scope**', '`kc-admin-api`', '**Default**', 'no rights']) {
    assert.ok(text.includes(part), part);
  }
  assert.match(section, /`status: 401`[^.]*`kc-admin-api`/);
  assert.match(section, /`status: 403`[^.]*`manage-users`/);
  assert.ok(read(SPEC).includes('`kc-admin-api`'), 'the spec names the scope');
});
