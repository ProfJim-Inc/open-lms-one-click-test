import { ErrorBody } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { asc, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import { testApp } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { type RouteInfo } from '../../http/route.js';
import { registerConsentRoutes } from '../consents.js';

const ISO = expect.stringMatching(/^\d{4}-\d\d-\d\dT/);
const NOTICE = 'v1';

let t: OpenTestDb;
let signIn: SignIn;
let org: string;

const app = () => testApp((api) => registerConsentRoutes(api, () => t.db), signIn.authenticate).app;
const withToken = <R extends { set: (k: string, v: string) => R }>(req: R, token?: string) =>
  token ? req.set('authorization', `Bearer ${token}`) : req;
const getConsents = (token?: string) => withToken(request(app()).get('/me/consents'), token);
const putConsent = (source: string, body: unknown, token?: string) =>
  withToken(request(app()).put(`/me/consents/${source}`), token).send(body as object);
const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;
const detailPaths = (body: unknown) =>
  ErrorBody.parse(body).error.details?.map((detail) => detail.path);

const NEVER_ANSWERED = [
  { source: 'crm', granted: false, noticeVersion: NOTICE },
  { source: 'docs', granted: false, noticeVersion: NOTICE },
  { source: 'tickets', granted: false, noticeVersion: NOTICE },
];

function eventsOf(userId: string) {
  return t.db
    .select()
    .from(schema.consentEvents)
    .where(eq(schema.consentEvents.userId, userId))
    .orderBy(asc(schema.consentEvents.recordedAt));
}

const learner = (): Promise<Caller> => signIn.caller(org);

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});

describe('the consent routes in the app', () => {
  it('are declared through the route helper for any signed-in person', () => {
    const routes = createApp().locals.routes as RouteInfo[];
    expect(routes.filter((r) => r.path.startsWith('/me/consents'))).toEqual([
      { method: 'get', path: '/me/consents', access: 'signed-in' },
      { method: 'put', path: '/me/consents/:source', access: 'signed-in' },
    ]);
  });
});

describe('who may read or answer', () => {
  it('asks to sign in when there is no token', async () => {
    const read = await getConsents();
    const write = await putConsent('crm', { granted: true, noticeVersion: 'v1' });
    expect([read.status, write.status]).toEqual([401, 401]);
    expect(codeOf(write.body)).toBe('unauthenticated');
  });

  it('turns away a signed-in person nobody added', async () => {
    const res = await getConsents(await signIn.idp.token({ sub: 'stranger' }));
    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('not_registered');
  });
});

describe('GET /me/consents', () => {
  it('lists every source as no, with no date, before any answer', async () => {
    const { token } = await learner();
    const res = await getConsents(token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ consents: NEVER_ANSWERED });
  });
});

describe('PUT /me/consents/:source', () => {
  it('records the answer in the history and makes it current', async () => {
    const { userId, token } = await learner();
    const res = await putConsent('crm', { granted: true, noticeVersion: NOTICE }, token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ source: 'crm', granted: true, updatedAt: ISO });

    expect(await eventsOf(userId)).toEqual([
      expect.objectContaining({
        organisationId: org,
        source: 'crm',
        granted: true,
        actorId: null,
        noticeVersion: NOTICE,
      }),
    ]);
    const { body } = await getConsents(token);
    expect(body.consents).toContainEqual({
      source: 'crm',
      granted: true,
      updatedAt: ISO,
      noticeVersion: NOTICE,
    });
  });

  it('keeps every answer when a learner withdraws and grants again', async () => {
    const { userId, token } = await learner();
    await putConsent('docs', { granted: true, noticeVersion: 'v1' }, token);
    const withdrawn = await putConsent('docs', { granted: false, noticeVersion: 'v1' }, token);
    expect(withdrawn.body).toMatchObject({ source: 'docs', granted: false });
    expect((await getConsents(token)).body.consents).toContainEqual({
      source: 'docs',
      granted: false,
      updatedAt: ISO,
      noticeVersion: NOTICE,
    });

    await putConsent('docs', { granted: true, noticeVersion: 'v1' }, token);
    const history = await eventsOf(userId);
    expect(history.map((e) => [e.granted, e.noticeVersion])).toEqual([
      [true, 'v1'],
      [false, 'v1'],
      [true, 'v1'],
    ]);
    expect((await getConsents(token)).body.consents).toContainEqual({
      source: 'docs',
      granted: true,
      updatedAt: ISO,
      noticeVersion: NOTICE,
    });
  });

  it.each(['email', 'hr'])(
    'is 400 for source %s, naming it, and records nothing',
    async (source) => {
      const { userId, token } = await learner();
      const res = await putConsent(source, { granted: true, noticeVersion: 'v1' }, token);
      expect(res.status).toBe(400);
      expect(detailPaths(res.body)).toEqual(['params.source']);
      expect(await eventsOf(userId)).toEqual([]);
    },
  );

  it.each([
    { case: 'no notice version', body: { granted: true } },
    {
      case: 'a notice version over 100 characters',
      body: { granted: true, noticeVersion: 'v'.repeat(101) },
    },
    { case: 'no answer', body: { noticeVersion: 'v1' } },
  ])('is 400 for $case', async ({ body }) => {
    const { userId, token } = await learner();
    const res = await putConsent('crm', body, token);
    expect(res.status).toBe(400);
    expect(codeOf(res.body)).toBe('validation_failed');
    expect(await eventsOf(userId)).toEqual([]);
  });

  it('is 400 for a body naming a user, and records nothing', async () => {
    const ada = await learner();
    const bo = await learner();
    const body = { granted: true, noticeVersion: NOTICE, userId: bo.userId };
    const res = await putConsent('crm', body, ada.token);
    expect(res.status).toBe(400);
    expect(codeOf(res.body)).toBe('validation_failed');
    expect([...(await eventsOf(ada.userId)), ...(await eventsOf(bo.userId))]).toEqual([]);
  });

  it.each(['v999', 'v0', 'V1'])(
    'is 409 notice_outdated for notice version %s, and records nothing',
    async (noticeVersion) => {
      const { userId, token } = await learner();
      const res = await putConsent('crm', { granted: true, noticeVersion }, token);
      expect(res.status).toBe(409);
      expect(codeOf(res.body)).toBe('notice_outdated');
      expect(detailPaths(res.body)).toEqual(['body.noticeVersion']);
      expect(await eventsOf(userId)).toEqual([]);
    },
  );

  // None may reach the database: Postgres refuses a NUL in text, which would answer 500.
  it.each([
    { case: 'only whitespace', noticeVersion: '   ' },
    { case: 'a NUL after the version', noticeVersion: 'v1\u0000' },
    { case: 'only a NUL', noticeVersion: '\u0000' },
  ])('is 409, never 500, for a notice version of $case', async ({ noticeVersion }) => {
    const { userId, token } = await learner();
    const res = await putConsent('crm', { granted: true, noticeVersion }, token);
    expect(res.status).toBe(409);
    expect(codeOf(res.body)).toBe('notice_outdated');
    expect(await eventsOf(userId)).toEqual([]);
  });
});

describe("a learner's consents are their own", () => {
  it("are not read or changed by another learner's calls", async () => {
    const ada = await learner();
    const bo = await learner();
    await putConsent('crm', { granted: true, noticeVersion: 'v1' }, ada.token);

    expect((await getConsents(bo.token)).body).toEqual({ consents: NEVER_ANSWERED });
    await putConsent('crm', { granted: false, noticeVersion: 'v1' }, bo.token);

    expect((await getConsents(ada.token)).body.consents).toContainEqual({
      source: 'crm',
      granted: true,
      updatedAt: ISO,
      noticeVersion: NOTICE,
    });
    expect(await eventsOf(ada.userId)).toHaveLength(1);
    expect(await eventsOf(bo.userId)).toHaveLength(1);
  });
});
