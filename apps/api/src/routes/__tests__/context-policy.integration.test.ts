import { ErrorBody } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import { testApp } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { type RouteInfo } from '../../http/route.js';
import { registerContextPolicyRoutes } from '../context-policy.js';

const ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c02';
const OTHER_ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c03';
const pathOf = (itemId: string) => `/admin/items/${itemId}/context-policy`;

let t: OpenTestDb;
let signIn: SignIn;
let orgA: string;
let orgB: string;
let adminA: Caller;
let adminB: Caller;

const app = () =>
  testApp((api) => registerContextPolicyRoutes(api, () => t.db), signIn.authenticate).app;
const getPolicy = (itemId: string, token?: string) => {
  const req = request(app()).get(pathOf(itemId));
  return token ? req.set('authorization', `Bearer ${token}`) : req;
};
const putPolicy = (itemId: string, token: string, body: unknown) =>
  request(app())
    .put(pathOf(itemId))
    .set('authorization', `Bearer ${token}`)
    .send(body as object);
const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;
const detailPaths = (body: unknown) =>
  ErrorBody.parse(body).error.details?.map((detail) => detail.path);

async function storedRows(itemId: string) {
  return t.db
    .select()
    .from(schema.contextPolicies)
    .where(eq(schema.contextPolicies.itemId, itemId));
}

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
  adminA = await signIn.caller(orgA, 'admin');
  adminB = await signIn.caller(orgB, 'admin');
});

afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});

describe('the context policy routes in the app', () => {
  it('are declared through the route helper behind context.manage', () => {
    const routes = createApp().locals.routes as RouteInfo[];
    expect(routes.filter((r) => r.path === '/admin/items/:itemId/context-policy')).toEqual([
      { method: 'get', path: '/admin/items/:itemId/context-policy', access: 'context.manage' },
      { method: 'put', path: '/admin/items/:itemId/context-policy', access: 'context.manage' },
    ]);
  });
});

describe('who may read or set a context policy', () => {
  it('checks the admin token for OTP before granting context.manage', async ({
    onTestFinished,
  }) => {
    vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
    onTestFinished(() => vi.unstubAllEnvs());
    const verified = await signIn.idp.token({ sub: `subject-${adminA.userId}`, amr: ['otp'] });

    expect((await getPolicy(ITEM, adminA.token)).status).toBe(403);
    expect((await getPolicy(ITEM, verified)).status).toBe(200);
  });

  it('asks to sign in when there is no token', async () => {
    const res = await getPolicy(ITEM);
    expect(res.status).toBe(401);
    expect(codeOf(res.body)).toBe('unauthenticated');
  });

  it.each([
    { case: 'a learner', role: undefined },
    { case: 'an author', role: 'author' },
    { case: 'a manager', role: 'manager' },
  ])('is 403 for $case, reading or writing', async ({ role }) => {
    const caller = await signIn.caller(orgA, role);
    const read = await getPolicy(ITEM, caller.token);
    const write = await putPolicy(ITEM, caller.token, { allowedFields: ['role'] });
    expect([read.status, write.status]).toEqual([403, 403]);
    expect(codeOf(write.body)).toBe('forbidden');
  });

  it('is 403, not 400, for a learner sending a bad body', async () => {
    const learner = await signIn.caller(orgA);
    expect((await putPolicy(ITEM, learner.token, { allowedFields: ['salary'] })).status).toBe(403);
  });

  it.each(['admin', 'it_admin'])('lets an org-wide %s read and write', async (role) => {
    const caller = await signIn.caller(orgA, role);
    expect((await putPolicy(OTHER_ITEM, caller.token, { allowedFields: ['team'] })).status).toBe(
      200,
    );
    expect((await getPolicy(OTHER_ITEM, caller.token)).body.allowedFields).toEqual(['team']);
  });
});

describe('GET /admin/items/:itemId/context-policy', () => {
  it('denies everything for an item with no policy', async () => {
    const unset = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c09';
    const res = await getPolicy(unset, adminA.token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ itemId: unset, allowedFields: [] });
  });

  it('accepts any id Postgres can hold, not only RFC 4122 ones', async () => {
    const guid = '0c3b5d7e-9f10-0a2b-0c3d-4e5f6a7b8c0b';
    expect((await putPolicy(guid, adminA.token, { allowedFields: ['role'] })).status).toBe(200);
    const res = await getPolicy(guid, adminA.token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ itemId: guid, allowedFields: ['role'] });
  });

  it('reads an item id typed in upper case as the same item, answered in lower case', async () => {
    const item = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c0c';
    await putPolicy(item, adminA.token, { allowedFields: ['team'] });
    const res = await getPolicy(item.toUpperCase(), adminA.token);
    expect(res.body).toMatchObject({ itemId: item, allowedFields: ['team'] });
  });

  it('is 400 for an item id that is not a uuid, naming the field', async () => {
    const res = await getPolicy('coach-1', adminA.token);
    expect(res.status).toBe(400);
    expect(detailPaths(res.body)).toEqual(['params.itemId']);
  });
});

describe('PUT /admin/items/:itemId/context-policy', () => {
  it('stores the policy for the caller organisation and answers it', async () => {
    const res = await putPolicy(ITEM, adminA.token, { allowedFields: ['role', 'skills', 'deals'] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      itemId: ITEM,
      allowedFields: ['role', 'skills', 'deals'],
      updatedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
    });
    expect((await getPolicy(ITEM, adminA.token)).body).toEqual(res.body);
  });

  it('replaces the stored policy, keeping one row', async () => {
    await putPolicy(ITEM, adminA.token, { allowedFields: ['role', 'skills', 'deals'] });
    const res = await putPolicy(ITEM, adminA.token, { allowedFields: ['skills'] });
    expect(res.body.allowedFields).toEqual(['skills']);
    const rows = await t.db
      .select()
      .from(schema.contextPolicies)
      .where(
        and(
          eq(schema.contextPolicies.organisationId, orgA),
          eq(schema.contextPolicies.itemId, ITEM),
        ),
      );
    expect(rows.map((row) => row.allowedFields)).toEqual([['skills']]);
  });

  it('accepts an empty list, which denies everything', async () => {
    const res = await putPolicy(ITEM, adminA.token, { allowedFields: [] });
    expect(res.status).toBe(200);
    expect(res.body.allowedFields).toEqual([]);
  });

  it.each([
    { case: 'an unknown field', body: { allowedFields: ['salary'] } },
    { case: 'a field listed twice', body: { allowedFields: ['deals', 'deals'] } },
    { case: 'no list', body: {} },
  ])('is 400 for $case, naming the field', async ({ body }) => {
    const res = await putPolicy(ITEM, adminA.token, body);
    expect(res.status).toBe(400);
    expect(codeOf(res.body)).toBe('validation_failed');
    expect(detailPaths(res.body)?.every((path) => path.startsWith('body.allowedFields'))).toBe(
      true,
    );
  });

  it.each([
    { case: 'another organisation', extra: () => ({ organisationId: orgB }) },
    { case: 'an item id', extra: () => ({ itemId: OTHER_ITEM }) },
  ])('is 400 for a body naming $case, and stores nothing', async ({ extra }) => {
    const item = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c0a';
    const res = await putPolicy(item, adminA.token, { allowedFields: ['role'], ...extra() });
    expect(res.status).toBe(400);
    expect(codeOf(res.body)).toBe('validation_failed');
    expect(await storedRows(item)).toEqual([]);
  });
});

describe('the audit record of a policy change', () => {
  const recordsOf = (itemId: string) =>
    t.db.select().from(schema.auditEvents).where(eq(schema.auditEvents.targetId, itemId));

  it('says who changed which item, in which request, and the fields before and after', async () => {
    const item = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c0d';
    const first = await putPolicy(item, adminA.token, { allowedFields: ['role'] });
    const second = await putPolicy(item, adminA.token, { allowedFields: ['role', 'skills'] });

    const by = { organisationId: orgA, actorType: 'person', actorId: adminA.userId };
    const what = { action: 'context_policy.updated', targetType: 'course', targetId: item };
    expect(await recordsOf(item)).toMatchObject([
      {
        ...by,
        ...what,
        requestId: first.headers['x-request-id'],
        details: { allowedFields: ['role'], previousAllowedFields: [] },
      },
      {
        ...by,
        ...what,
        requestId: second.headers['x-request-id'],
        details: { allowedFields: ['role', 'skills'], previousAllowedFields: ['role'] },
      },
    ]);
  });

  it('is not written for a refused save, a bad body or a save that changes nothing', async () => {
    const item = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c0e';
    const learner = await signIn.caller(orgA);
    await putPolicy(item, learner.token, { allowedFields: ['role'] });
    await putPolicy(item, adminA.token, { allowedFields: ['salary'] });
    await putPolicy(item, adminA.token, { allowedFields: [] });
    expect(await recordsOf(item)).toEqual([]);
  });
});

describe('a context policy belongs to one organisation', () => {
  it("is invisible to another organisation's admin, and a write there makes their own row", async () => {
    await putPolicy(ITEM, adminA.token, { allowedFields: ['role', 'skills', 'deals'] });
    expect((await getPolicy(ITEM, adminB.token)).body).toEqual({ itemId: ITEM, allowedFields: [] });

    const res = await putPolicy(ITEM, adminB.token, { allowedFields: ['team'] });
    expect(res.status).toBe(200);

    const byOrg = Object.fromEntries(
      (await storedRows(ITEM)).map((row) => [row.organisationId, row.allowedFields]),
    );
    expect(byOrg).toEqual({ [orgA]: ['role', 'skills', 'deals'], [orgB]: ['team'] });
    expect((await getPolicy(ITEM, adminA.token)).body.allowedFields).toEqual([
      'role',
      'skills',
      'deals',
    ]);
  });
});
