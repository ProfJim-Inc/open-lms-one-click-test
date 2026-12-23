import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { testAccess } from './access-fixture.js';
import { CALLBACKS } from './simulated-assistant.js';

const issuer = 'https://id.example.test/realms/lms';
const metadata = '/.well-known/oauth-authorization-server/realms/lms';
const withIssuer = (value: string) =>
  createApp({ mcp: { ...testAccess(signedInAs(PERSON)), issuer: value } });
const app = withIssuer(issuer);
const register = (body: object) => request(app).post('/mcp/register').send(body);

describe('what the LMS says about sign-in', () => {
  it('sends the assistant to Keycloak for everything but its client ID', async () => {
    const { body } = await request(app).get(metadata).expect(200);
    const keycloak = issuer + '/protocol/openid-connect';
    expect(body).toMatchObject({
      issuer,
      authorization_endpoint: keycloak + '/auth',
      token_endpoint: keycloak + '/token',
      jwks_uri: keycloak + '/certs',
      registration_endpoint: 'https://learn.example.test/mcp/register',
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      authorization_response_iss_parameter_supported: true,
    });
  });

  it('offers only the scopes both clients have, since Keycloak refuses any other', async () => {
    const { body } = await request(app).get(metadata);
    const scopes = ['openid', 'email', 'profile', 'offline_access', 'mcp:read'];
    expect((body as { scopes_supported: string[] }).scopes_supported).toEqual(scopes);
  });

  it('says nothing for a sign-in server that is not Keycloak', async () => {
    const other = withIssuer('https://id.example.test');
    await request(other).get('/.well-known/oauth-authorization-server').expect(404);
    await request(other).post('/mcp/register').send({}).expect(404);
  });

  it('is absent with MCP off', async () => {
    const off = createApp({});
    await request(off).get(metadata).expect(404);
    await request(off).post('/mcp/register').send({}).expect(404);
  });
});

describe('asking for a client ID', () => {
  it.each([
    ['lms-claude', CALLBACKS['lms-claude']],
    ['lms-chatgpt', CALLBACKS['lms-chatgpt']],
    ['lms-chatgpt', 'https://chatgpt.com/connector/oauth/a1_B-2'],
  ])('gives %s to its own callback, and no secret', async (clientId, callback) => {
    const answer = await register({ redirect_uris: [callback], client_name: 'Anything' });
    expect(answer.status).toBe(201);
    expect(answer.headers['cache-control']).toBe('no-store');
    expect(answer.body).toEqual({
      client_id: clientId,
      redirect_uris: [callback],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    });
  });

  it.each([
    ['another site', ['https://evil.example.test/callback']],
    ['a look-alike host', ['https://claude.ai.example.test/api/mcp/auth_callback']],
    ['extra text after the callback', ['https://claude.ai/api/mcp/auth_callback?next=x']],
    ['a second address that is not theirs', [CALLBACKS['lms-claude'], 'https://evil.example.test']],
    ['both assistants at once', Object.values(CALLBACKS)],
  ])('refuses %s', async (_name, redirect_uris) => {
    const answer = await register({ redirect_uris });
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({ error: 'invalid_redirect_uri' });
    expect(JSON.stringify(answer.body)).not.toContain('lms-');
  });

  it.each([{}, { redirect_uris: [] }, { redirect_uris: 'x' }, { redirect_uris: [1] }])(
    'refuses a request without callbacks %#',
    async (body) => {
      expect((await register(body)).body).toMatchObject({ error: 'invalid_redirect_uri' });
    },
  );

  it('logs which client was given or that one was refused, and never the address', async () => {
    const log = vi.fn();
    const { mountRegistration } = await import('../registration.js');
    const express = (await import('express')).default;
    const logged = express();
    mountRegistration(logged, { ...testAccess(signedInAs(PERSON)), issuer }, log);
    const ask = (uri: string) =>
      request(logged)
        .post('/mcp/register')
        .send({ redirect_uris: [uri] });
    await ask(CALLBACKS['lms-claude']);
    await ask('https://evil.example.test/private');
    const lines = log.mock.calls.map(([line]) => line as Record<string, unknown>);
    expect(lines).toMatchObject([
      { level: 'info', msg: 'mcp client given', client: 'lms-claude' },
      { level: 'info', msg: 'mcp client refused' },
    ]);
    expect(JSON.stringify(lines)).not.toContain('evil');
  });
});
