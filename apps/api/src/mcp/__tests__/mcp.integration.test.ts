import { ErrorBody } from '@open-lms/contracts';
import { schema, type Database } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { createLogger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import { eq } from 'drizzle-orm';
import { type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { createApp, type AppOptions } from '../../app.js';
import { createAuthenticate } from '../../auth/authenticate.js';
import { loadPrincipal } from '../../auth/principal.js';
import { createTokenVerifier } from '../../auth/token.js';
import {
  seedAccountExecutive,
  type SeededLearner,
} from '../../modules/profile/__tests__/seed-learner.js';
import { testAccess } from './access-fixture.js';
import { connect, post, rpc } from './mcp-client.js';

let idp: FakeIdentityProvider;
let t: OpenTestDb;
let orgA: string;
let orgB: string;
let ae: SeededLearner;
let other: SeededLearner;

function appWithLogs(options: AppOptions = {}) {
  const capture = captureLogs();
  const logger = createLogger({ service: 'api', destination: capture.stream });
  const verify = createTokenVerifier({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE });
  const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims));
  const app = createApp({
    db: t.db,
    authenticate,
    logger,
    mcp: testAccess(options.authenticate ?? authenticate),
    ...options,
  });
  return { app, lines: capture.lines };
}

async function signedIn(userId: string): Promise<string> {
  const subject = `subject-${userId}`;
  await t.db.update(schema.users).set({ externalId: subject }).where(eq(schema.users.id, userId));
  return idp.token({ sub: subject });
}

const textOf = (result: Record<string, unknown>) =>
  JSON.parse((result.content as { text: string }[])[0]?.text ?? '') as unknown;

const getAs = (path: string, token: string) =>
  request(appWithLogs().app).get(path).set('authorization', `Bearer ${token}`);

beforeAll(async () => {
  idp = await startIdentityProvider();
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
  ae = await seedAccountExecutive(t.db, orgA);
  other = await seedAccountExecutive(t.db, orgB);
});

afterAll(async () => {
  await idp.close();
  await t.close();
});

describe('tools/list', () => {
  it('publishes five learner reads with no caller-selected identity', async () => {
    const { client, close } = await connect(appWithLogs().app, await signedIn(ae.userId));
    const { tools } = await client.listTools();
    await close();
    expect(tools.map((tool) => tool.name)).toEqual([
      'get_current_user',
      'get_my_learning_profile',
      'list_my_courses',
      'get_course',
      'get_my_progress',
    ]);
    for (const tool of tools) {
      expect(tool.description).toEqual(expect.any(String));
      expect(tool.annotations?.readOnlyHint).toBe(true);
      const fields = Object.keys(tool.inputSchema.properties ?? {}).sort();
      if (tool.name === 'list_my_courses') {
        expect(fields).toEqual(['cursor', 'limit']);
      } else if (['get_course', 'get_my_progress'].includes(tool.name)) {
        expect(fields).toEqual(['courseId']);
        expect(tool.inputSchema.required ?? []).toEqual(
          tool.name === 'get_course' ? ['courseId'] : [],
        );
      } else {
        expect(fields).toEqual([]);
      }
    }
  });
});

describe('tools/call', () => {
  it.each([
    ['get_my_learning_profile', '/me/profile'],
    ['get_current_user', '/me'],
  ])('%s answers the same JSON as GET %s', async (name, path) => {
    const token = await signedIn(ae.userId);
    const { client, close } = await connect(appWithLogs().app, token);
    const result = await client.callTool({ name, arguments: {} });
    await close();
    const direct = await getAs(path, token);
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toEqual(direct.body);
  });

  it('answers each learner with their own profile, whatever id the call sends', async () => {
    const token = await signedIn(other.userId);
    const { client, close } = await connect(appWithLogs().app, token);
    const result = await client.callTool({
      name: 'get_my_learning_profile',
      arguments: { userId: ae.userId },
    });
    await close();
    expect(textOf(result)).toMatchObject({ userId: other.userId });
    expect(JSON.stringify(result)).not.toContain(ae.userId);
  });

  // The tool runs its route's own steps, so it writes the route's domain line, ids only.
  it('writes the learner profile read line for get_my_learning_profile, as GET /me/profile does', async () => {
    const { app, lines } = appWithLogs();
    const { client, close } = await connect(app, await signedIn(ae.userId));
    const result = await client.callTool({ name: 'get_my_learning_profile', arguments: {} });
    await close();
    expect(result.isError).toBeFalsy();
    const read = lines().filter((line) => line.msg === 'learner profile read');
    expect(read).toEqual([
      expect.objectContaining({ learnerId: ae.userId, self: true, userId: ae.userId }),
    ]);
    expect(read[0]).toHaveProperty('reqId', expect.any(String));
  });

  // The SDK's McpServer answers an unknown tool as a tool error, not a JSON-RPC error.
  it('answers an unknown tool with an MCP tool error naming it', async () => {
    const { client, close } = await connect(appWithLogs().app, await signedIn(ae.userId));
    const result = await client.callTool({ name: 'all_profiles', arguments: {} });
    await close();
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain('Tool all_profiles not found');
  });

  it('answers a refusal from the route as a tool error with its code and the request id', async () => {
    const outsider = { ...PERSON, id: ae.userId, organisationId: orgB };
    const { app } = appWithLogs({ authenticate: signedInAs(outsider) });
    const res = await rpc(app, undefined, 'tools/call', {
      name: 'get_my_learning_profile',
      arguments: {},
    });
    expect(res.status).toBe(200);
    expect(res.body.result.isError).toBe(true);
    expect(textOf(res.body.result)).toEqual({
      error: {
        code: 'not_found',
        message: 'There is no such learner',
        requestId: res.headers['x-request-id'],
      },
    });
  });

  it('answers a database failure as internal, and logs why without the SQL', async () => {
    const broken = await openTestDb();
    await broken.close();
    const caller = { ...PERSON, id: ae.userId, organisationId: orgA };
    const { app, lines } = appWithLogs({
      db: broken.db as Database,
      authenticate: signedInAs(caller),
    });
    const res = await rpc(app, undefined, 'tools/call', {
      name: 'get_my_learning_profile',
      arguments: {},
    });
    const error = ErrorBody.parse(textOf(res.body.result)).error;
    expect(error).toEqual({
      code: 'internal',
      message: 'Something went wrong',
      requestId: res.headers['x-request-id'],
    });
    expect(JSON.stringify(res.body)).not.toMatch(/select|learner_profiles|\bat /i);
    const failure = lines().find((line) => line.msg === 'mcp tool call');
    expect(failure).toMatchObject({
      level: 50,
      status: 500,
      code: 'internal',
      error: expect.stringContaining('database query failed'),
      stack: expect.stringMatching(/^\s*at /),
    });
    expect(JSON.stringify(failure)).not.toMatch(/select|learner_profiles/i);
  });
});

describe('the /mcp body', () => {
  const overLimit = () => ({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/list',
    params: { pad: 'x'.repeat(1024 * 1024) },
  });

  it('is refused over 1 MB, as the API refuses it, with 413 payload_too_large', async () => {
    const res = await post(appWithLogs().app, await signedIn(ae.userId), overLimit());
    expect(res.status).toBe(413);
    expect(ErrorBody.parse(res.body).error.code).toBe('payload_too_large');
  });

  it('is refused when it is not JSON, with 400 bad_json', async () => {
    const res = await post(appWithLogs().app, await signedIn(ae.userId), '{"jsonrpc":');
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('bad_json');
  });

  it('is not read before sign-in', async () => {
    const res = await post(appWithLogs().app, undefined, overLimit());
    expect(res.status).toBe(401);
  });
});

describe('sign-in at /mcp', () => {
  it('asks for a Bearer token when there is none', async () => {
    const res = await rpc(appWithLogs().app, undefined, 'tools/list');
    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toContain('resource_metadata=');
    expect(ErrorBody.parse(res.body).error.code).toBe('unauthenticated');
  });

  it('turns away a signed-in person nobody added', async () => {
    const res = await rpc(appWithLogs().app, await idp.token({ sub: 'stranger' }), 'tools/list');
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('not_registered');
  });

  it('turns away a deactivated person', async () => {
    const gone = await seedPerson(t.db, orgA, { status: 'deactivated', deactivatedAt: new Date() });
    const res = await rpc(appWithLogs().app, await signedIn(gone), 'tools/list');
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('deactivated');
  });

  it('answers 405 to a GET, which would open a stream this server does not offer', async () => {
    const token = await signedIn(ae.userId);
    const res = await request(appWithLogs().app)
      .get('/mcp')
      .set('authorization', `Bearer ${token}`);
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe('POST');
  });
});

describe('the Origin header at /mcp', () => {
  const LMS_ORIGIN = 'https://lms.example.test';
  const FOREIGN_ORIGIN = 'https://evil.example';
  const allowingLms = { mcpOrigins: [LMS_ORIGIN] };

  const listFrom = (app: Express, token: string | undefined, origin: string) =>
    post(app, token, { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }).set(
      'origin',
      origin,
    );

  it('refuses an Origin that is not allowed with 403 and a JSON-RPC error', async () => {
    const { app } = appWithLogs(allowingLms);
    const res = await listFrom(app, await signedIn(ae.userId), FOREIGN_ORIGIN);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      jsonrpc: '2.0',
      error: { code: -32000, message: expect.any(String) },
      id: null,
    });
  });

  it('refuses every Origin when none is allowed, so an unset list fails closed', async () => {
    const res = await listFrom(appWithLogs().app, await signedIn(ae.userId), LMS_ORIGIN);
    expect(res.status).toBe(403);
  });

  it('refuses a foreign Origin before sign-in, so no token is checked', async () => {
    const res = await listFrom(appWithLogs(allowingLms).app, undefined, FOREIGN_ORIGIN);
    expect(res.status).toBe(403);
  });

  it('refuses a foreign Origin on GET too', async () => {
    const res = await request(appWithLogs(allowingLms).app)
      .get('/mcp')
      .set('authorization', `Bearer ${await signedIn(ae.userId)}`)
      .set('origin', FOREIGN_ORIGIN);
    expect(res.status).toBe(403);
  });

  it('answers an allowed Origin as before', async () => {
    const { app } = appWithLogs(allowingLms);
    const res = await listFrom(app, await signedIn(ae.userId), LMS_ORIGIN);
    expect(res.status).toBe(200);
    expect(res.body.result.tools).toHaveLength(5);
  });

  // Assistants' connectors call from their own servers, which send no Origin.
  it('answers a request with no Origin, whatever the list', async () => {
    const res = await rpc(appWithLogs().app, await signedIn(ae.userId), 'tools/list');
    expect(res.status).toBe(200);
  });

  it('writes one line with the request id and the origin host, never its path', async () => {
    const { app, lines } = appWithLogs(allowingLms);
    const res = await listFrom(app, undefined, `${FOREIGN_ORIGIN}:8443/leak?q=secret`);
    const refused = lines().filter((line) => line.msg === 'mcp origin refused');
    expect(refused).toEqual([
      expect.objectContaining({ host: 'evil.example:8443', reqId: res.headers['x-request-id'] }),
    ]);
    expect(Object.keys(refused[0] ?? {}).sort()).toEqual(
      ['host', 'level', 'msg', 'reqId', 'service', 'time'].sort(),
    );
    expect(JSON.stringify(lines())).not.toMatch(/leak|secret/);
  });
});

describe('JSON-RPC batches at /mcp', () => {
  const profileCall = (id: number) => ({
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name: 'get_my_learning_profile', arguments: {} },
  });
  const batches = [
    ['two calls', [profileCall(1), profileCall(2)]],
    ['an empty array', []],
  ] as const;

  it.each(batches)('refuses %s with 400 and Invalid Request', async (_case, batch) => {
    const res = await post(appWithLogs().app, await signedIn(ae.userId), [...batch]);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      jsonrpc: '2.0',
      error: { code: -32600, message: expect.stringMatching(/batch/i) },
      id: null,
    });
  });

  it('runs none of the calls in a batch', async () => {
    const { app, lines } = appWithLogs();
    await post(app, await signedIn(ae.userId), [profileCall(1), profileCall(2)]);
    expect(lines().filter((line) => line.msg === 'mcp tool call')).toEqual([]);
  });

  it('writes one line with the request id and caller id alone', async () => {
    const { app, lines } = appWithLogs();
    const res = await post(app, await signedIn(ae.userId), [profileCall(1)]);
    const refused = lines().filter((line) => line.msg === 'mcp batch refused');
    expect(refused).toEqual([
      expect.objectContaining({ userId: ae.userId, reqId: res.headers['x-request-id'] }),
    ]);
    expect(Object.keys(refused[0] ?? {}).sort()).toEqual(
      ['level', 'msg', 'reqId', 'service', 'time', 'userId'].sort(),
    );
  });
});

describe('MCP_ENABLED off', () => {
  it('leaves /mcp unmounted, so it is the normal 404', async () => {
    const { app } = appWithLogs({ mcp: undefined });
    const res = await rpc(app, await signedIn(ae.userId), 'tools/list');
    expect(res.status).toBe(404);
    expect(ErrorBody.parse(res.body).error.code).toBe('not_found');
  });
});

describe('MCP logs', () => {
  it('write one line per tool call with the tool, caller, request id and status', async () => {
    const { app, lines } = appWithLogs();
    const token = await signedIn(ae.userId);
    const res = await rpc(app, token, 'tools/call', {
      name: 'get_my_learning_profile',
      arguments: { note: 'secret-argument' },
    });
    const calls = lines().filter((line) => line.msg === 'mcp tool call');
    expect(calls).toEqual([
      expect.objectContaining({
        tool: 'get_my_learning_profile',
        userId: ae.userId,
        reqId: res.headers['x-request-id'],
        status: 200,
      }),
    ]);
    const all = JSON.stringify(lines());
    for (const text of ['secret-argument', 'Account Executive', 'Negotiation', 'EMEA Sales']) {
      expect(all).not.toContain(text);
    }
  });

  it('give the error code of a failed call', async () => {
    const outsider = { ...PERSON, id: ae.userId, organisationId: orgB };
    const { app, lines } = appWithLogs({ authenticate: signedInAs(outsider) });
    await rpc(app, undefined, 'tools/call', { name: 'get_my_learning_profile', arguments: {} });
    expect(lines().filter((line) => line.msg === 'mcp tool call')).toEqual([
      expect.objectContaining({ tool: 'get_my_learning_profile', status: 404, code: 'not_found' }),
    ]);
  });

  it('write one line per tool list with the caller, request id and how many tools', async () => {
    const { app, lines } = appWithLogs();
    const res = await rpc(app, await signedIn(ae.userId), 'tools/list');
    const listed = lines().filter((line) => line.msg === 'mcp tools listed');
    expect(listed).toEqual([
      expect.objectContaining({ userId: ae.userId, reqId: res.headers['x-request-id'], tools: 5 }),
    ]);
    expect(JSON.stringify(listed)).not.toMatch(/get_current_user|get_my_learning_profile/);
  });

  it('write the reason code alone when no token is sent', async () => {
    const { app, lines } = appWithLogs();
    const res = await rpc(app, undefined, 'tools/list');
    const refused = lines().filter((line) => line.msg === 'mcp sign-in refused');
    expect(refused).toEqual([
      expect.objectContaining({
        level: 30,
        code: 'unauthenticated',
        reqId: res.headers['x-request-id'],
      }),
    ]);
    expect(Object.keys(refused[0] ?? {}).sort()).toEqual(
      ['code', 'level', 'msg', 'reqId', 'service', 'time'].sort(),
    );
  });

  it.each([
    [
      'a verified email nobody added',
      'stranger@example.test',
      'no single person who has not signed in yet has the email in the token',
    ],
    ['a token with no email', undefined, 'the token has no email'],
  ])(
    'say why sign-in was refused for %s, by subject and never by email',
    async (_case, email, why) => {
      const { app, lines } = appWithLogs();
      const res = await rpc(app, await idp.token({ sub: 'stranger', email }), 'tools/list');
      expect(res.status).toBe(403);
      expect(lines().filter((line) => line.msg === 'mcp sign-in refused')).toEqual([
        expect.objectContaining({
          level: 30,
          code: 'not_registered',
          reqId: res.headers['x-request-id'],
          error: `no account for subject stranger: ${why}`,
        }),
      ]);
      expect(lines().filter((line) => line.msg === 'request failed')).toEqual([]);
      expect(JSON.stringify(lines())).not.toMatch(/example\.test|eyJ/);
    },
  );

  it('say why, as an error, when the sign-in keys cannot be fetched', async () => {
    const { app, lines } = appWithLogs();
    const token = await idp.token({ sub: 'stranger' });
    idp.failWith(503);
    const res = await rpc(app, token, 'tools/list');
    idp.failWith(200);
    expect(res.status).toBe(503);
    const refused = lines().filter((line) => line.msg === 'mcp sign-in refused');
    expect(refused).toEqual([
      expect.objectContaining({
        level: 50,
        code: 'auth_unavailable',
        error: expect.any(String),
        stack: expect.stringMatching(/^\s*at /),
      }),
    ]);
    expect(JSON.stringify(refused)).not.toMatch(/example\.test|eyJ/);
  });
});
