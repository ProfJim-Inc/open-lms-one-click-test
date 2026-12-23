import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(path, 'utf8');
const scripts = readdirSync('deploy/keycloak').filter((name) => name.endsWith('.sh'));

test('the image and Compose both hold every Keycloak script', () => {
  const image = read('deploy/docker/keycloak.Dockerfile');
  const compose = read('deploy/compose/docker-compose.yml');
  assert.ok(scripts.length > 0);
  for (const name of scripts) {
    assert.match(image, new RegExp(`^COPY .*deploy/keycloak/${name} .*/opt/keycloak/bin/$`, 'm'));
    const mount = `../keycloak/${name}:/opt/keycloak/bin/${name}:ro`;
    assert.ok(compose.includes(`\n      - ${mount}\n`), name);
  }
});

test('the image and Compose both hold the whole theme, the mail part included', () => {
  assert.match(
    read('deploy/docker/keycloak.Dockerfile'),
    /^COPY deploy\/keycloak\/themes \/opt\/keycloak\/themes$/m,
  );
  const mount = '../keycloak/themes/open-lms:/opt/keycloak/themes/open-lms:ro';
  assert.ok(read('deploy/compose/docker-compose.yml').includes(`\n      - ${mount}\n`));
});
