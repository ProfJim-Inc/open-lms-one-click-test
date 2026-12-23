import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { test } from 'node:test';

const compose = readFileSync('deploy/one-click/docker-compose.yml', 'utf8');
const template = readFileSync('deploy/one-click/template.toml', 'utf8');
const settings = compose.replace(/^\s*#.*$/gm, '').replace(/ #.*$/gm, '');
const used = new Set([...settings.matchAll(/\$\{([A-Z0-9_]+)/g)].map((match) => match[1]));

test('one file is enough: nothing is built, mounted from a checkout or put on a host port', () => {
  assert.doesNotMatch(settings, /^\s+(build|ports):/m);
  const mounts = [...settings.matchAll(/^\s+volumes: \['([^']+)'\]/gm)].map((match) => match[1]);
  assert.deepEqual(mounts, ['db:/var/lib/postgresql/data', 'files:/data']);
});

test('the first admin address is the only thing that has to be typed', () => {
  const required = [...settings.matchAll(/\$\{([A-Z_]+):\?/g)].map((match) => match[1]);
  assert.deepEqual(
    [...new Set(required)].filter((name) => !name.startsWith('SERVICE_')),
    ['BOOTSTRAP_ADMIN_EMAIL'],
  );
});

test('no required setting has a message, which Coolify would fill in as its value', () => {
  assert.doesNotMatch(settings, /:\?[^}]/);
});

test('Dokploy gets a value for every setting that Coolify makes itself', () => {
  const given = [...template.matchAll(/^ {2}"([A-Z0-9_]+)=/gm)].map((match) => match[1]);
  const wanted = [...used].filter((name) => name.startsWith('SERVICE_'));
  assert.deepEqual(given.sort(), [...wanted, 'BOOTSTRAP_ADMIN_EMAIL'].sort());
});

test('both make the install key as 32 random bytes in base64, which the API asks for', () => {
  // Coolify's SERVICE_BASE64_ is not base64 of random bytes, despite its name.
  assert.match(settings, /CONNECTOR_SECRETS_KEY: \$\{SERVICE_REALBASE64_INSTALLKEY\}/);
  assert.match(template, /^install_key = "\$\{base64:32\}"$/m);
  assert.match(template, /"SERVICE_REALBASE64_INSTALLKEY=\$\{install_key\}"/);
});

test('both platforms send each public address to the same service and port', () => {
  const coolify = [...settings.matchAll(/^\s+- SERVICE_URL_([A-Z]+)_(\d+)\s*$/gm)].map(
    ([, name, port]) => `${name.toLowerCase()}:${port}`,
  );
  const dokploy = [...template.matchAll(/^serviceName = "(\w+)"\nport = (\d+)$/gm)].map(
    ([, name, port]) => `${name}:${port}`,
  );
  assert.deepEqual(coolify.sort(), ['auth:8080', 'web:3000']);
  assert.deepEqual(dokploy.sort(), coolify);
});

test('the Dokploy import text holds both files', () => {
  const r = spawnSync(process.execPath, ['scripts/dokploy-import.mjs'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(Buffer.from(r.stdout, 'base64').toString()), {
    compose,
    config: template,
  });
});
