import { ErrorBody, PEOPLE_LIMITS } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loggedApp, type Line } from '../../__tests__/logged-app.js';
import { allAudit, auditAbout, personRow } from '../../__tests__/people.js';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import { createApp } from '../../app.js';
import { testAccess } from '../../mcp/__tests__/access-fixture.js';

const PATH = '/me/name';
const BEFORE = 'Riya Before';
const AFTER = 'Riya After';

let t: OpenTestDb;
let signIn: SignIn;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});

type Overrides = Partial<typeof schema.users.$inferInsert>;

/** Someone who has signed in and holds no role. */
async function learner(overrides: Overrides = {}): Promise<Caller> {
  const userId = await seedPerson(t.db, org, { displayName: BEFORE, status: 'active' });
  const token = await signIn.tokenFor(userId);
  if (Object.keys(overrides).length > 0) {
    await t.db.update(schema.users).set(overrides).where(eq(schema.users.id, userId));
  }
  return { userId, token };
}

/** One request through the real app: its answer, and what it logged beside the request line. */
async function sent(method: 'get' | 'put', caller?: Caller, body?: object) {
  const { app, lines } = loggedApp({ db: t.db, authenticate: signIn.authenticate });
  const call = request(app)[method](PATH);
  const signed = caller ? call.set('authorization', `Bearer ${caller.token}`) : call;
  const res = await (body === undefined ? signed : signed.send(body));
  const events = lines().filter((line: Line) => String(line.msg).startsWith('own name'));
  return { res, events, logged: JSON.stringify(lines()) };
}
const save = (caller: Caller | undefined, body: object) => sent('put', caller, body);
const nameOf = async (caller: Caller) => (await personRow(t, caller.userId))?.displayName;
const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;

describe('a person changing their own name', () => {
  it('works for someone with no role, and answers with the trimmed name', async () => {
    const me = await learner();
    const { res } = await save(me, { displayName: `  ${AFTER} ` });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ displayName: AFTER, canChange: true });
    expect(await nameOf(me)).toBe(AFTER);
  });

  it('shows in who they are at once', async () => {
    const me = await learner();
    await save(me, { displayName: AFTER });
    const { app } = loggedApp({ db: t.db, authenticate: signIn.authenticate });
    const res = await request(app).get('/me').set('authorization', `Bearer ${me.token}`);
    expect(res.body.displayName).toBe(AFTER);
  });

  it('is audited as their own change, without the name', async () => {
    const me = await learner();
    const { res } = await save(me, { displayName: AFTER });

    expect(await auditAbout(t, me.userId)).toEqual([
      {
        action: 'person.updated',
        actorType: 'person',
        actorId: me.userId,
        details: { changed: ['displayName'] },
        requestId: res.headers['x-request-id'],
      },
    ]);
  });

  it('is logged by id only', async () => {
    const me = await learner();
    const { events, logged } = await save(me, { displayName: AFTER });

    expect(events).toEqual([expect.objectContaining({ msg: 'own name saved', userId: me.userId })]);
    expect(logged).not.toMatch(/Riya|example\.test/);
  });
});

describe('what a person cannot change here', () => {
  it.each([
    ['the id of someone else', (other: Caller) => ({ id: other.userId })],
    ['an email', () => ({ email: 'new@example.test' })],
    ['a role', () => ({ roles: ['admin'] })],
  ])('%s is refused, and nothing changes', async (_what, extra) => {
    const [me, other] = [await learner(), await learner()];
    const before = await t.db.select().from(schema.users);

    const { res } = await save(me, { displayName: AFTER, ...extra(other) });

    expect(res.status).toBe(400);
    expect(await t.db.select().from(schema.users)).toEqual(before);
  });

  it('has no address that names another person', async () => {
    const [me, other] = [await learner(), await learner()];
    const { app } = loggedApp({ db: t.db, authenticate: signIn.authenticate });
    for (const path of [`${PATH}/${other.userId}`, `/people/${other.userId}`]) {
      const res = await request(app)
        .put(path)
        .set('authorization', `Bearer ${me.token}`)
        .send({ displayName: AFTER });
      expect(res.status).toBe(404);
    }
    expect(await nameOf(other)).toBe(BEFORE);
  });

  it.each([
    ['an empty name', '   '],
    ['a name that is too long', 'a'.repeat(PEOPLE_LIMITS.displayName + 1)],
  ])('refuses %s', async (_what, displayName) => {
    const me = await learner();
    const { res } = await save(me, { displayName });

    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.details?.map(({ path }) => path)).toEqual([
      'body.displayName',
    ]);
    expect(await nameOf(me)).toBe(BEFORE);
  });

  it('refuses a name that a directory gives, says why, and logs the reason', async () => {
    const me = await learner({ source: 'scim', sourceId: 'dir-7' });
    const { res, events, logged } = await save(me, { displayName: AFTER });

    expect(res.status).toBe(409);
    expect(ErrorBody.parse(res.body).error).toMatchObject({
      code: 'conflict',
      message: expect.stringContaining('directory'),
    });
    expect(await nameOf(me)).toBe(BEFORE);
    expect(events).toEqual([
      expect.objectContaining({
        msg: 'own name refused',
        reason: 'name_from_directory',
        userId: me.userId,
      }),
    ]);
    expect(logged).not.toMatch(/Riya|example\.test/);
  });
});

describe('who may ask', () => {
  it.each(['get', 'put'] as const)('%s asks someone signed out to sign in', async (method) => {
    const { res } = await sent(method, undefined, method === 'put' ? { displayName: AFTER } : {});
    expect([res.status, codeOf(res.body)]).toEqual([401, 'unauthenticated']);
  });

  it('refuses a deactivated person, and records nothing', async () => {
    const me = await learner({ status: 'deactivated', deactivatedAt: new Date() });
    const audited = (await allAudit(t)).length;
    const { res } = await save(me, { displayName: AFTER });

    expect([res.status, codeOf(res.body)]).toEqual([403, 'deactivated']);
    expect(await nameOf(me)).toBe(BEFORE);
    expect(await allAudit(t)).toHaveLength(audited);
  });

  it('is no tool for an assistant', () => {
    const access = testAccess(signIn.authenticate);
    const { routes } = createApp({ db: t.db, mcp: access }).locals as {
      routes: { path: string; mcp?: unknown }[];
    };
    const mine = routes.filter(({ path }) => path === PATH);
    expect(mine).toHaveLength(2);
    expect(mine.filter(({ mcp }) => mcp !== undefined)).toEqual([]);
  });
});

describe('reading my own name', () => {
  it.each<[string, Overrides, boolean]>([
    ['added by hand may change it', {}, true],
    ['from a directory may not', { source: 'scim', sourceId: 'dir-8' }, false],
  ])('says that someone %s', async (_who, overrides, canChange) => {
    const { res } = await sent('get', await learner(overrides));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ displayName: BEFORE, canChange });
  });
});
