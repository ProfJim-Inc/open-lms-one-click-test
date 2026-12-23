import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { schema } from '@open-lms/db';
import {
  openTestDb,
  seedCourse,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import {
  AUDIENCE,
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { createAuthenticate } from '../../auth/authenticate.js';
import { loadAssistantPrincipal, loadPrincipal } from '../../auth/principal.js';
import { createTokenVerifier } from '../../auth/token.js';
import { assistantAccess } from '../access.js';
import { authorize, listen, startIssuer, type LocalServer } from './simulated-assistant.js';

let t: OpenTestDb;
let signer: FakeIdentityProvider;
let issuer: LocalServer;
let lms: LocalServer;
let resource: string;
let webToken: string;
let learner: string;
let own: string;
let peer: string;
let foreign: string;
const subject = 'learner-subject';
const metadata = '/.well-known/oauth-protected-resource/mcp';

async function enrol(organisationId: string, userId: string) {
  const courseId = await seedCourse(t.db, organisationId);
  await t.db.insert(schema.enrolments).values({ organisationId, userId, courseId });
  return courseId;
}

function app(enabled: boolean) {
  const env = {
    MCP_ENABLED: String(enabled),
    MCP_RESOURCE_URL: resource,
    OIDC_ISSUER: issuer.url,
    OIDC_JWKS_URL: signer.jwksUrl.href,
    OIDC_AUDIENCE: AUDIENCE,
  };
  const verify = createTokenVerifier({
    issuer: issuer.url,
    jwksUrl: signer.jwksUrl,
    audience: AUDIENCE,
  });
  return createApp({
    db: t.db,
    authenticate: createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims)),
    mcp: assistantAccess(env, (claims) => loadAssistantPrincipal(t.db, claims)),
  });
}

beforeAll(async () => {
  t = await openTestDb();
  const org = await seedOrganisation(t.db);
  const other = await seedOrganisation(t.db);
  learner = await seedPerson(t.db, org, { externalId: subject, status: 'active' });
  own = await enrol(org, learner);
  peer = await enrol(org, await seedPerson(t.db, org));
  foreign = await enrol(other, await seedPerson(t.db, other));
  signer = await startIdentityProvider();
  issuer = await startIssuer(signer, subject);
  webToken = await signer.token({ iss: issuer.url, sub: subject });
  lms = await listen((url) => {
    resource = url + '/mcp';
    return app(true);
  });
});

afterAll(async () => {
  await Promise.all([lms?.close(), issuer?.close(), signer?.close(), t?.close()]);
});

const bearer = (token: string) => ({ authorization: 'Bearer ' + token });
async function read(path: string, token: string) {
  return fetch(lms.url + path, { headers: bearer(token) });
}

async function call(client: Client, name: string, args: Record<string, string> = {}) {
  const before = await t.db.select().from(schema.enrolments).orderBy(schema.enrolments.id);
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).toBeFalsy();
  expect(await t.db.select().from(schema.attempts)).toHaveLength(0);
  expect(await t.db.select().from(schema.enrolments).orderBy(schema.enrolments.id)).toEqual(before);
  return JSON.parse((result.content as { text: string }[])[0].text) as unknown;
}

async function checkTools(client: Client) {
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual([
    'get_course',
    'get_current_user',
    'get_my_learning_profile',
    'get_my_progress',
    'list_my_courses',
  ]);
  expect(await call(client, 'get_current_user')).toMatchObject({ id: learner });
  expect(await call(client, 'get_my_learning_profile')).toMatchObject({ userId: learner });
  expect(await call(client, 'list_my_courses')).toMatchObject({ items: [{ course: { id: own } }] });
  expect(await call(client, 'get_course', { courseId: own })).toMatchObject({
    course: { id: own },
  });
  expect(await call(client, 'get_my_progress', { courseId: own })).toMatchObject({
    courseId: own,
    state: 'not_started',
    attempt: null,
  });
}

describe('a learner connects an assistant', () => {
  it.each(['lms-claude', 'lms-chatgpt'])(
    'discovers, consents and reads all five tools with %s',
    async (clientId) => {
      const info = await read('/me/mcp-connection', webToken);
      expect(await info.json()).toEqual({
        enabled: true,
        url: resource,
        providers: ['claude', 'chatgpt'],
      });
      const token = await authorize(resource, issuer.url, clientId);
      const client = new Client({ name: clientId, version: '1' });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(resource), {
          requestInit: { headers: bearer(token) },
        }),
      );
      const before = await t.db.select().from(schema.enrolments).orderBy(schema.enrolments.id);
      try {
        await checkTools(client);
        for (const courseId of [peer, foreign]) {
          for (const name of ['get_course', 'get_my_progress']) {
            const denied = await client.callTool({ name, arguments: { courseId } });
            expect(denied.isError).toBe(true);
            expect(JSON.stringify(denied.content)).not.toContain(courseId);
          }
        }
      } finally {
        await client.close();
      }
      expect(await t.db.select().from(schema.attempts)).toHaveLength(0);
      expect(await t.db.select().from(schema.enrolments).orderBy(schema.enrolments.id)).toEqual(
        before,
      );
      for (const path of ['/me', '/me/courses', '/me/mcp-connection']) {
        expect((await read(path, token)).status).toBe(401);
      }
    },
  );
  it('keeps ordinary web access while refusing web and anonymous MCP calls', async () => {
    expect((await read('/me', webToken)).status).toBe(200);
    for (const headers of [{}, bearer(webToken)]) {
      expect((await fetch(resource, { method: 'POST', headers })).status).toBe(401);
    }
  });
  it('keeps the endpoint and discovery absent when disabled', async () => {
    const off = await listen(() => app(false));
    try {
      expect((await fetch(off.url + '/mcp', { method: 'POST' })).status).toBe(404);
      expect((await fetch(off.url + metadata)).status).toBe(404);
      expect((await fetch(off.url + '/me', { headers: bearer(webToken) })).status).toBe(200);
      const info = await fetch(off.url + '/me/mcp-connection', { headers: bearer(webToken) });
      expect(await info.json()).toEqual({ enabled: false, url: null, providers: [] });
    } finally {
      await off.close();
    }
  });
});
