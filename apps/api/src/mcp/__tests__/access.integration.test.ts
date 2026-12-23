import { openTestDb, type OpenTestDb } from '@open-lms/db/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startIdentityProvider,
  ISSUER,
  AUDIENCE,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { PERSON } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { createAuthenticate } from '../../auth/authenticate.js';
import { createTokenVerifier } from '../../auth/token.js';
import { assistantAccess, startAssistantAccess } from '../access.js';
import { rpc } from './mcp-client.js';

const resource = 'https://learn.example.test/mcp';
const metadata = '/.well-known/oauth-protected-resource/mcp';
const assistant = { aud: resource, azp: 'lms-claude', scope: 'openid mcp:read' };
let idp: FakeIdentityProvider;
let store: OpenTestDb;
beforeAll(async () => {
  idp = await startIdentityProvider();
  store = await openTestDb();
});
afterAll(async () => {
  await idp.close();
  await store.close();
});

function setup(enabled = true, extra: Record<string, string> = {}) {
  const env = {
    OIDC_ISSUER: ISSUER,
    OIDC_AUDIENCE: AUDIENCE,
    OIDC_JWKS_URL: idp.jwksUrl.href,
    MCP_RESOURCE_URL: resource,
    MCP_ENABLED: String(enabled),
    ...extra,
  };
  const load = async () => PERSON;
  const authenticate = createAuthenticate(
    createTokenVerifier({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE }),
    load,
  );
  return createApp({ db: store.db, authenticate, mcp: assistantAccess(env, load) });
}
describe('an install with MCP on and a setting missing', () => {
  it.each([
    ['MCP_RESOURCE_URL', { MCP_RESOURCE_URL: undefined }],
    ['OIDC_ISSUER, left to discovery', { OIDC_ISSUER: '' }],
  ])('still serves the web API without %s, with /mcp off', async (_setting, missing) => {
    const env = {
      MCP_ENABLED: 'true',
      MCP_RESOURCE_URL: resource,
      OIDC_ISSUER: ISSUER,
      OIDC_AUDIENCE: AUDIENCE,
      OIDC_JWKS_URL: idp.jwksUrl.href,
      ...missing,
    };
    const load = async () => PERSON;
    const authenticate = createAuthenticate(
      createTokenVerifier({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE }),
      load,
    );
    const started = startAssistantAccess(env, load, () => undefined);
    const app = createApp({ authenticate, mcp: started.access, mcpBroken: started.broken });
    const web = 'Bearer ' + (await idp.token());
    await request(app).get('/me').set('Authorization', web).expect(200);
    const connection = await request(app).get('/me/mcp-connection').set('Authorization', web);
    expect(connection.body).toEqual({ enabled: false, url: null, providers: [] });
    await request(app).get(metadata).expect(404);
    await request(app).post('/mcp').expect(404);
  });
});

describe('assistant sign-in boundary', () => {
  it('advertises its name, the configured issuer and canonical resource even behind a proxy', async () => {
    const app = setup();
    const r = await request(app).get(metadata).set('Host', 'other.example.test').expect(200);
    expect(r.body).toMatchObject({
      resource,
      resource_name: 'Open LMS',
      authorization_servers: [ISSUER],
      scopes_supported: ['mcp:read'],
    });
    const challenge = await rpc(app, undefined, 'tools/list');
    expect(challenge.status).toBe(401);
    expect(challenge.headers['www-authenticate']).toContain(
      'resource_metadata="https://learn.example.test' + metadata + '"',
    );
  });
  it("advertises the install's own name when it has one", async () => {
    const app = setup(true, { LMS_NAME: 'Acme' });
    const r = await request(app).get(metadata).expect(200);
    expect(r.body).toMatchObject({ resource, resource_name: 'Acme LMS' });
  });
  it.each(['lms-claude', 'lms-chatgpt'])(
    'allows %s only on MCP and reuses the caller for route permissions',
    async (azp) => {
      const app = setup();
      const token = await idp.token({ ...assistant, azp });
      const r = await rpc(app, token, 'tools/call', { name: 'get_current_user', arguments: {} });
      expect(r.body.result.isError).toBeFalsy();
      expect(JSON.parse(r.body.result.content[0].text).id).toBe(PERSON.id);
      for (const path of ['/me', '/me/mcp-connection']) {
        await request(app)
          .get(path)
          .set('Authorization', 'Bearer ' + token)
          .expect(401);
      }
    },
  );
  it.each([
    {},
    { aud: resource },
    { ...assistant, scope: 'mcp:read-extra' },
    { ...assistant, azp: 'other' },
    { ...assistant, aud: AUDIENCE },
    { ...assistant, aud: [resource, AUDIENCE] },
    { ...assistant, aud: undefined, azp: resource },
  ])('rejects a non-assistant grant %#', async (claims) => {
    const token = await idp.token(claims);
    expect((await rpc(setup(), token, 'tools/list')).status).toBe(401);
  });
  it('does not allow an assistant client with a mixed audience to call the web API', async () => {
    const token = await idp.token({ ...assistant, aud: [resource, AUDIENCE] });
    await request(setup())
      .get('/me')
      .set('Authorization', 'Bearer ' + token)
      .expect(401);
  });
  it.each([true, false])('reports enabled=%s to a signed-in web user only', async (enabled) => {
    const app = setup(enabled);
    await request(app).get('/me/mcp-connection').expect(401);
    const web = await idp.token();
    const r = await request(app)
      .get('/me/mcp-connection')
      .set('Authorization', 'Bearer ' + web)
      .expect(200);
    expect(r.body).toEqual({
      enabled,
      url: enabled ? resource : null,
      providers: enabled ? ['claude', 'chatgpt'] : [],
    });
    if (!enabled) {
      await request(app).get(metadata).expect(404);
      await request(app).post('/mcp').expect(404);
    }
  });
});
