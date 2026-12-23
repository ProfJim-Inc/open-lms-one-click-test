import { URL } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerClient } from '../register-mcp-client.mjs';

const env = {
  OIDC_ISSUER: 'https://id.example.test/realms/lms',
  MCP_RESOURCE_URL: 'https://learn.example.test/mcp',
  KEYCLOAK_ADMIN_TOKEN: 'test-only',
};
const claude = 'https://claude.ai/api/mcp/auth_callback';
const chat = 'https://chatgpt.com/connector_platform_oauth_redirect';

function realm() {
  const clients = [];
  const scopes = [];
  const send = async (url, options) => {
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    const items = new URL(url).pathname.endsWith('/clients') ? clients : scopes;
    if (options.method === 'POST') {
      items.push(JSON.parse(options.body));
      return new globalThis.Response(null, { status: 201 });
    }
    return globalThis.Response.json(items);
  };
  return { send, clients, scopes };
}

for (const [client, redirect] of [
  ['lms-claude', claude],
  ['lms-chatgpt', chat],
  ['lms-chatgpt', 'https://chatgpt.com/connector/oauth/example-1'],
]) {
  test('registers only the exact consent and S256 callback ' + redirect, async () => {
    const { clients, scopes, send } = realm();
    await registerClient(env, { client, redirect }, send);
    const [app] = clients;
    assert.equal(app.consentRequired, true);
    assert.equal(app.publicClient, true);
    assert.equal(app.directAccessGrantsEnabled, false);
    assert.equal(app.attributes['pkce.code.challenge.method'], 'S256');
    assert.deepEqual(app.redirectUris, [redirect]);
    assert.equal(
      scopes[0].protocolMappers[0].config['included.custom.audience'],
      env.MCP_RESOURCE_URL,
    );
    await registerClient(env, { client, redirect }, send);
    assert.equal(clients.length, 1);
    assert.equal(scopes.length, 1);
    app.consentRequired = false;
    await assert.rejects(registerClient(env, { client, redirect }, send), /differs/);
  });
}
for (const [client, redirect, name] of [
  ['lms-claude', claude, 'Claude'],
  ['lms-chatgpt', chat, 'ChatGPT'],
]) {
  test(`names ${client} "${name}" so the consent screen is readable`, async () => {
    const { clients, send } = realm();
    await registerClient(env, { client, redirect }, send);
    assert.equal(clients[0].name, name);
  });
}
// The API links an invited person on their first sign-in by the verified email in the token.
test('puts the email in every assistant token so a first sign-in can be linked', async () => {
  const { clients, send } = realm();
  await registerClient(env, { client: 'lms-claude', redirect: claude }, send);
  assert.deepEqual(clients[0].defaultClientScopes, ['basic', 'email', 'mcp:read']);
});
// Keycloak answers invalid_scope when one requested scope is not assigned to the client.
for (const [assistant, client, redirect, asked] of [
  ['Claude', 'lms-claude', claude, 'offline_access'],
  ['ChatGPT', 'lms-chatgpt', chat, 'profile'],
]) {
  test(`lets ${assistant} ask for ${asked} without making it a default scope`, async () => {
    const { clients, send } = realm();
    await registerClient(env, { client, redirect }, send);
    assert.ok(clients[0].optionalClientScopes.includes(asked));
    assert.ok(!clients[0].defaultClientScopes.includes(asked));
  });
}
test('assigns only the optional scopes the assistants ask for', async () => {
  const { clients, send } = realm();
  await registerClient(env, { client: 'lms-claude', redirect: claude }, send);
  assert.deepEqual(clients[0].optionalClientScopes, ['offline_access', 'profile']);
});
for (const redirect of [
  claude + '*',
  chat,
  claude + '?foo=bar',
  'http://claude.ai/api/mcp/auth_callback',
]) {
  test('rejects mismatched or non-exact callback ' + redirect, async () => {
    await assert.rejects(
      registerClient(env, { client: 'lms-claude', redirect }, realm().send),
      /callback/,
    );
  });
}
test('refuses an existing scope that grants a different audience', async () => {
  const { scopes, clients, send } = realm();
  scopes.push({ name: 'mcp:read', protocolMappers: [] });
  await assert.rejects(
    registerClient(env, { client: 'lms-claude', redirect: claude }, send),
    /differs/,
  );
  assert.equal(clients.length, 0);
});
for (const host of ['localhost:8080', '127.0.0.1:8080', '[::1]:8080']) {
  test(
    'registers on a loopback HTTP realm, as the Keycloak check in CI does: ' + host,
    async () => {
      const { clients, send } = realm();
      const local = { ...env, OIDC_ISSUER: `http://${host}/realms/lms` };
      await registerClient(local, { client: 'lms-claude', redirect: claude }, send);
      assert.equal(clients.length, 1);
    },
  );
}
test('never sends the admin token over HTTP to another host', async () => {
  const { clients, scopes, send } = realm();
  const remote = { ...env, OIDC_ISSUER: 'http://id.example.test/realms/lms' };
  await assert.rejects(
    registerClient(remote, { client: 'lms-claude', redirect: claude }, send),
    /HTTPS/,
  );
  assert.equal(clients.length + scopes.length, 0);
});
test('never includes response text or credentials in failures', async () => {
  await assert.rejects(
    registerClient(
      env,
      { client: 'lms-claude', redirect: claude },
      async () => new globalThis.Response('private', { status: 403 }),
    ),
    { message: 'Keycloak registration failed (403)' },
  );
});
