import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import request, { type Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  domainLine,
  domainLines,
  launchApp,
  loggedApp,
  type Line,
} from '../../__tests__/logged-app.js';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import { seedAccountExecutive } from '../../modules/profile/__tests__/seed-learner.js';

const ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c02';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const POLICY = `/admin/items/${ITEM}/context-policy`;
const POLICY_ROUTE = '/admin/items/:itemId/context-policy';

let t: OpenTestDb;
let signIn: SignIn;
let org: string;
let admin: Caller;
let learner: Caller;

type Send = (client: ReturnType<typeof request>) => request.Test;

/** Sends one request through the real app and returns its answer and every line it wrote. */
async function sent(caller: Caller, send: Send, withDb = true) {
  const { app, lines } = loggedApp({
    db: withDb ? t.db : undefined,
    authenticate: signIn.authenticate,
  });
  const res: Response = await send(request(app)).set('authorization', `Bearer ${caller.token}`);
  return { res, lines: lines(), reqId: res.headers['x-request-id'] as string };
}

const putPolicy =
  (allowedFields: unknown): Send =>
  (client) =>
    client.put(POLICY).send({ allowedFields });
const putConsent: Send = (client) =>
  client.put('/me/consents/crm').send({ granted: true, noticeVersion: 'v1' });

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
  org = await seedOrganisation(t.db);
  admin = await signIn.caller(org, 'admin');
  const ae = await seedAccountExecutive(t.db, org);
  learner = { userId: ae.userId, token: await signIn.tokenFor(ae.userId) };
});

afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});

describe('domain lines', () => {
  it('logs a learner reading their own profile', async () => {
    const { res, lines, reqId } = await sent(learner, (client) => client.get('/me/profile'));

    expect(res.status).toBe(200);
    expect(domainLines(lines)).toEqual([
      domainLine(reqId, learner.userId, 'learner profile read', {
        learnerId: learner.userId,
        self: true,
      }),
    ]);
  });

  it("logs an admin reading another learner's profile", async () => {
    const path = `/admin/learners/${learner.userId}/profile`;
    const { lines, reqId } = await sent(admin, (client) => client.get(path));

    expect(domainLines(lines)).toEqual([
      domainLine(reqId, admin.userId, 'learner profile read', {
        learnerId: learner.userId,
        self: false,
      }),
    ]);
  });

  it('logs a saved policy by item and field count, never by field', async () => {
    const { lines, reqId } = await sent(admin, putPolicy(['role', 'skills', 'deals']));

    expect(domainLines(lines)).toEqual([
      domainLine(reqId, admin.userId, 'context policy saved', { itemId: ITEM, fieldCount: 3 }),
    ]);
  });

  it('logs a recorded consent by source and answer', async () => {
    const { lines, reqId } = await sent(learner, putConsent);

    expect(domainLines(lines)).toEqual([
      domainLine(reqId, learner.userId, 'consent recorded', { source: 'crm', granted: true }),
    ]);
  });

  it.each<[string, () => Caller, Send]>([
    ['a policy', () => admin, (client) => client.get(POLICY)],
    ['the consents', () => learner, (client) => client.get('/me/consents')],
  ])('logs only the request line for reading %s', async (_what, caller, send) => {
    const { res, lines } = await sent(caller(), send);

    expect(res.status).toBe(200);
    expect(lines).toEqual([expect.objectContaining({ status: 200 })]);
  });
});

describe('packet lines from a launch handler', () => {
  async function launched(installMode: string) {
    const { logger, lines } = loggedApp({});
    const app = launchApp(t.db, signIn.authenticate, logger);
    const res = await request(app)
      .post('/test/launch')
      .set('authorization', `Bearer ${learner.token}`)
      .send({ itemId: ITEM, installMode });
    return { lines: lines(), reqId: res.headers['x-request-id'] as string };
  }

  it('carry the request id and the learner on a built packet', async () => {
    const { lines, reqId } = await launched('connected');

    expect(domainLines(lines)).toEqual([
      domainLine(reqId, learner.userId, 'context packet built', {
        itemId: ITEM,
        itemKind: 'coach',
        weakSkillCount: expect.any(Number),
        blocks: expect.any(Array),
      }),
    ]);
  });

  it('carry the request id and the learner on a refused packet', async () => {
    const { lines, reqId } = await launched('internal-only');

    expect(domainLines(lines)).toEqual([
      domainLine(reqId, learner.userId, 'context packet refused', {
        itemId: ITEM,
        reason: 'internal-only',
      }),
    ]);
  });
});

describe('refusals log one id-only line', () => {
  it('logs an unknown learner by id and reason', async () => {
    const path = `/admin/learners/${UNKNOWN_ID}/profile`;
    const { res, lines, reqId } = await sent(admin, (client) => client.get(path));

    expect(res.status).toBe(404);
    expect(domainLines(lines)).toEqual([
      domainLine(reqId, admin.userId, 'learner profile refused', {
        learnerId: UNKNOWN_ID,
        reason: 'not_found',
      }),
    ]);
  });

  it('logs a missing permission by route, permission and the parsed path params', async () => {
    const { res, lines, reqId } = await sent(learner, putPolicy(['role']));

    expect(res.status).toBe(403);
    expect(domainLines(lines)).toEqual([
      domainLine(reqId, learner.userId, 'access refused', {
        route: POLICY_ROUTE,
        permission: 'context.manage',
        params: { itemId: ITEM },
      }),
    ]);
  });

  it('keeps the probed learner apart from the caller', async () => {
    const path = `/admin/learners/${UNKNOWN_ID}/profile`;
    const { res, lines, reqId } = await sent(learner, (client) => client.get(path));

    expect(res.status).toBe(403);
    expect(domainLines(lines)).toEqual([
      domainLine(reqId, learner.userId, 'access refused', {
        route: '/admin/learners/:userId/profile',
        permission: 'progress.read',
        params: { userId: UNKNOWN_ID },
      }),
    ]);
  });

  it('leaves out path params the route would not accept', async () => {
    const send: Send = (client) =>
      client.put('/admin/items/not-an-item/context-policy').send({ allowedFields: ['role'] });
    const { res, lines, reqId } = await sent(learner, send);

    expect(res.status).toBe(403);
    expect(domainLines(lines)).toEqual([
      domainLine(reqId, learner.userId, 'access refused', {
        route: POLICY_ROUTE,
        permission: 'context.manage',
      }),
    ]);
  });

  it('logs an outdated consent notice by source and reason', async () => {
    const send: Send = (client) =>
      client.put('/me/consents/crm').send({ granted: true, noticeVersion: 'v999' });
    const { res, lines, reqId } = await sent(learner, send);

    expect(res.status).toBe(409);
    expect(domainLines(lines)).toEqual([
      domainLine(reqId, learner.userId, 'consent refused', {
        source: 'crm',
        reason: 'notice_outdated',
      }),
    ]);
  });
});

describe('failures log through the error handler only', () => {
  const statusesOf = (lines: Line[]) => lines.map((line) => line.status ?? line.msg);

  it('writes no domain line for a policy with an unknown field', async () => {
    const { res, lines } = await sent(admin, putPolicy(['salary']));

    expect(res.status).toBe(400);
    expect(statusesOf(lines)).toEqual([400]);
  });

  it('writes why it failed and the request line, and no domain line, on a 500', async () => {
    const { res, lines, reqId } = await sent(learner, putConsent, false);

    expect(res.status).toBe(500);
    expect(lines).toEqual([
      expect.objectContaining({ level: 50, msg: 'request failed', reqId, code: 'internal' }),
      expect.objectContaining({ level: 50, status: 500, reqId }),
    ]);
  });
});
