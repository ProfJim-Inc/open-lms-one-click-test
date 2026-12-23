import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AUDIENCE,
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { createApp } from '../../app.js';
import { loadAssistantPrincipal } from '../../auth/principal.js';
import { assistantAccess } from '../access.js';
import { authorize, listen, type LocalServer } from './simulated-assistant.js';
import { startRealm, type Realm } from './simulated-realm.js';

let t: OpenTestDb;
let signer: FakeIdentityProvider;
let realm: Realm;
let lms: LocalServer;
let learner: string;
const subject = 'learner-subject';
const ASSISTANTS = ['lms-claude', 'lms-chatgpt'];

function app(origin: string) {
  const env = {
    MCP_ENABLED: 'true',
    MCP_RESOURCE_URL: origin + '/mcp',
    OIDC_ISSUER: realm.issuer,
    OIDC_JWKS_URL: signer.jwksUrl.href,
    OIDC_AUDIENCE: AUDIENCE,
  };
  return createApp({
    db: t.db,
    mcp: assistantAccess(env, (claims) => loadAssistantPrincipal(t.db, claims)),
  });
}

beforeAll(async () => {
  t = await openTestDb();
  const organisation = await seedOrganisation(t.db);
  learner = await seedPerson(t.db, organisation, { externalId: subject, status: 'active' });
  signer = await startIdentityProvider();
  realm = await startRealm(signer, subject);
  lms = await listen(app);
});

afterAll(async () => {
  await Promise.all([lms?.close(), realm?.close(), signer?.close(), t?.close()]);
});

const connect = (clientId: string, options: { typed: boolean }) =>
  authorize(lms.url + '/mcp', realm.issuer, clientId, options);

async function whoAmI(token: string): Promise<unknown> {
  const client = new Client({ name: 'assistant', version: '1' });
  const requestInit = { headers: { authorization: 'Bearer ' + token } };
  await client.connect(
    new StreamableHTTPClientTransport(new URL(lms.url + '/mcp'), { requestInit }),
  );
  try {
    const result = await client.callTool({ name: 'get_current_user', arguments: {} });
    return JSON.parse((result.content as { text: string }[])[0].text);
  } finally {
    await client.close();
  }
}

describe('with the sign-in address sent to the LMS', () => {
  beforeEach(() => realm.routeTo(lms.url));

  it.each(ASSISTANTS)('%s connects with the URL alone', async (clientId) => {
    const token = await connect(clientId, { typed: false });
    expect(await whoAmI(token)).toMatchObject({ id: learner });
  });

  it.each(ASSISTANTS)('%s still connects with a typed client ID', async (clientId) => {
    const token = await connect(clientId, { typed: true });
    expect(await whoAmI(token)).toMatchObject({ id: learner });
  });
});

describe('without that address, as installs are today', () => {
  beforeEach(() => realm.routeTo(undefined));

  it.each(ASSISTANTS)('%s connects with a typed client ID', async (clientId) => {
    const token = await connect(clientId, { typed: true });
    expect(await whoAmI(token)).toMatchObject({ id: learner });
  });

  it('is refused with the URL alone, because Keycloak registers nobody', async () => {
    await expect(connect('lms-claude', { typed: false })).rejects.toThrow();
  });
});
