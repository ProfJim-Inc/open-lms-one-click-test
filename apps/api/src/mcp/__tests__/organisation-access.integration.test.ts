import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { loadAssistantPrincipal, loadPrincipal } from '../../auth/principal.js';
import { assistantApp, assistantToken, RESOURCE } from './assistant-app.js';
import { rpc } from './mcp-client.js';

let t: OpenTestDb;
let idp: FakeIdentityProvider;
beforeAll(async () => {
  t = await openTestDb();
  idp = await startIdentityProvider();
});
afterAll(async () => {
  await idp.close();
  await t.close();
});

async function account() {
  const organisationId = await seedOrganisation(t.db);
  const subject = crypto.randomUUID();
  const id = await seedPerson(t.db, organisationId, { externalId: subject, status: 'active' });
  const token = (azp: string) => idp.token({ sub: subject, aud: RESOURCE, azp, scope: 'mcp:read' });
  return { organisationId, subject, id, token };
}

const tool = { name: 'get_current_user', arguments: {} };

describe('organisation MCP access on every signed request', () => {
  it('refuses a missing client identity even when a learner exists', async () => {
    const { subject } = await account();
    await expect(
      loadAssistantPrincipal(t.db, { subject, emailVerified: false }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  it.each(['chatgpt', 'claude'] as const)(
    'blocks an issued %s token only in the affected organisation',
    async (client) => {
      const app = assistantApp(t.db, idp);
      const learner = await account();
      const peer = await account();
      const token = await learner.token('lms-' + client);
      const other = await learner.token(client === 'chatgpt' ? 'lms-claude' : 'lms-chatgpt');
      expect((await rpc(app, token, 'tools/call', tool)).status).toBe(200);
      await t.db.insert(schema.mcpSettings).values({
        organisationId: learner.organisationId,
        enabled: true,
        chatgpt: client !== 'chatgpt',
        claude: client !== 'claude',
        version: 1,
      });
      expect((await rpc(app, token, 'tools/list')).status).toBe(403);
      expect((await rpc(app, token, 'tools/call', tool)).status).toBe(403);
      expect((await rpc(app, other, 'tools/call', tool)).status).toBe(200);
      expect((await rpc(app, await peer.token('lms-' + client), 'tools/list')).status).toBe(200);
    },
  );

  it('blocks both providers without restricting normal web sign-in', async () => {
    const app = assistantApp(t.db, idp);
    const { organisationId, token, id, subject } = await account();
    const issued = await Promise.all([token('lms-claude'), token('lms-chatgpt')]);
    for (const bearer of issued) {
      expect((await rpc(app, bearer, 'tools/list')).status).toBe(200);
    }
    await t.db.insert(schema.mcpSettings).values({
      organisationId,
      enabled: false,
      chatgpt: true,
      claude: true,
      version: 1,
    });
    for (const bearer of issued) {
      expect((await rpc(app, bearer, 'tools/list')).status).toBe(403);
      expect((await rpc(app, bearer, 'tools/call', tool)).status).toBe(403);
    }
    expect((await loadPrincipal(t.db, { subject, emailVerified: false })).id).toBe(id);
  });

  it('does not activate or link an invitation when the client is disabled', async () => {
    const organisationId = await seedOrganisation(t.db);
    const email = 'pending@example.test';
    const id = await seedPerson(t.db, organisationId, { email });
    await t.db.insert(schema.mcpSettings).values({
      organisationId,
      enabled: true,
      chatgpt: true,
      claude: false,
      version: 1,
    });
    const token = await assistantToken(idp, 'new-subject', email);
    expect((await rpc(assistantApp(t.db, idp), token, 'tools/list')).status).toBe(403);
    expect(await t.db.query.users.findFirst({ where: (u, { eq }) => eq(u.id, id) })).toMatchObject({
      status: 'invited',
      externalId: null,
    });
  });
});
