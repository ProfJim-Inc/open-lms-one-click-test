import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(path, 'utf8');
const CHART = 'deploy/helm/open-lms';
const SETTINGS = ['MCP_ENABLED', 'MCP_RESOURCE_URL', 'MCP_ALLOWED_ORIGINS'];
const PATHS = ['/mcp', '/.well-known/oauth-protected-resource/mcp'];
// On the sign-in host. Sent to the API, it lets an assistant find its client ID by itself.
const SIGN_IN_PATH = '/.well-known/oauth-authorization-server/realms/lms';

const config = JSON.parse(read(`${CHART}/values.schema.json`)).properties.config;

test('Compose passes every MCP setting to the API, off unless .env turns it on', () => {
  const compose = read('deploy/compose/docker-compose.yml');
  const api = compose.slice(compose.indexOf('\n  api:\n'), compose.indexOf('\n  web:\n'));
  for (const name of SETTINGS) {
    assert.ok(api.includes(`\n      ${name}: \${${name}:-`), name);
  }
  assert.ok(api.includes('\n      MCP_ENABLED: ${MCP_ENABLED:-false}\n'));
});

test('the chart takes every MCP setting under config and leaves MCP off', () => {
  const values = read(`${CHART}/values.yaml`);
  const shown = values.slice(values.indexOf('\nconfig:\n'), values.indexOf('\ntopologySpread'));
  for (const name of SETTINGS) {
    assert.ok(config.properties[name], name);
    assert.match(shown, new RegExp(`^  # ${name}: `, 'm'), name);
    assert.doesNotMatch(values, new RegExp(`^\\s*${name}:`, 'm'), name);
  }
});

test('the chart takes the MCP address the way the API reads it', () => {
  const pattern = new RegExp(config.properties.MCP_RESOURCE_URL.pattern);
  for (const value of [
    '',
    'https://learn.example.org/mcp',
    'https://learn.example.org:8443/mcp',
    'http://localhost:4000/mcp',
  ]) {
    assert.match(value, pattern);
  }
  for (const value of [
    'learn.example.org/mcp',
    'http://learn.example.org/mcp',
    'https://learn.example.org',
    'https://learn.example.org/mcp/',
    'https://learn.example.org/lms/mcp',
  ]) {
    assert.doesNotMatch(value, pattern);
  }
});

test('the install guides name every setting and address an assistant needs', () => {
  for (const guide of ['docs/deploy.md', 'deploy/helm/README.md']) {
    const text = read(guide);
    const section = text.split(/^## /m).find((part) => part.startsWith('AI assistants (MCP)'));
    assert.ok(section, guide);
    for (const needed of ['MCP_ENABLED', 'MCP_RESOURCE_URL', ...PATHS, SIGN_IN_PATH]) {
      assert.ok(section.includes(needed), `${guide}: ${needed}`);
    }
  }
});

test('the Compose proxy sends the API what an assistant asks for on both hosts', () => {
  const [, web, auth] = read('deploy/compose/Caddyfile').split(
    /^\{\$(?:LMS_WEB_URL|KC_HOSTNAME)\} \{$/m,
  );
  const paths = web.match(/@api path (.*)/)[1].split(' ');
  for (const path of [...PATHS, '/mcp/register']) {
    assert.ok(paths.includes(path), path);
  }
  assert.ok(auth.includes(`@assistants path ${SIGN_IN_PATH}\n`));
  const toApi = auth.indexOf('reverse_proxy @assistants api:4000');
  assert.ok(toApi > 0 && toApi < auth.indexOf('keycloak:8080'), 'the API answers before Keycloak');
});

test('the API gives a client ID to the callbacks the script registers, and no others', () => {
  const callbacks = (path) => read(path).match(/\/\^https:.*\$\/(?=[ ,])/g);
  const registered = callbacks('scripts/register-mcp-client.mjs');
  assert.equal(registered.length, 2);
  assert.deepEqual(callbacks('apps/api/src/mcp/registration.ts'), registered);
});
