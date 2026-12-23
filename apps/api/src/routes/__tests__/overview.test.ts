import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, Overview } from '@open-lms/contracts';
import { schema, type Database, type OverviewFigures } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { type Principal } from '../../auth/principal.js';
import { seedPrincipal } from '../../__tests__/people.js';
import { signedInAs, testApp } from '../../__tests__/test-app.js';
import { shortCache } from '../../overview/cache.js';
import { registerOverviewRoutes } from '../overview.js';

let t: OpenTestDb;
let org: string;
let sales: string;
let support: string;
let admin: Principal;
let manager: Principal;
let author: Principal;
let learner: Principal;

const DAY = 24 * 60 * 60 * 1000;
const keepNothing = () => shortCache<OverviewFigures>({ keepMs: 0, maxEntries: 1 });
const keepAMinute = () => shortCache<OverviewFigures>({ keepMs: 60_000, maxEntries: 10 });

function overviewAs(principal: Principal, cache = keepNothing()) {
  const db: Database = t.db;
  const { app } = testApp(
    (api) => registerOverviewRoutes(api, () => db, cache),
    signedInAs(principal),
  );
  return (query: Record<string, string> = {}) => request(app).get('/admin/overview').query(query);
}

const read = async (principal: Principal, cache = keepNothing()) => {
  const res = await overviewAs(principal, cache)();
  expect(res.status).toBe(200);
  return Overview.parse(res.body);
};

/** A manager held over units only: nothing across the organisation. */
const managerOver = (...units: string[]): Principal => ({
  ...learner,
  roles: [],
  permissions: [],
  unitRoles: units.map((orgUnitId) => ({
    orgUnitId,
    role: 'manager',
    permissions: ['people.read', 'progress.read'],
  })),
});

const place = (orgUnitId: string, userId: string) =>
  t.db.insert(schema.orgUnitMembers).values({ organisationId: org, orgUnitId, userId });

async function enrolled(userId: string, courseId: string, completedAt: Date | null = null) {
  await t.db
    .insert(schema.enrolments)
    .values({ organisationId: org, userId, courseId, completedAt });
}

const linkCourse = (title: string) => ({
  organisationId: org,
  title,
  published: true,
  kind: 'link' as const,
  contentUrl: 'https://example.test/page',
  completionRule: 'on_confirm' as const,
});

// Sales holds one active learner who finished and one invited three weeks ago; Support holds one
// active learner who has not finished. Two published courses and one draft.
beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  admin = await seedPrincipal(t, org, 'admin');
  manager = await seedPrincipal(t, org, 'manager');
  author = await seedPrincipal(t, org, 'author');
  learner = await seedPrincipal(t, org);
  sales = await seedUnit(t.db, org, { name: 'Sales' });
  support = await seedUnit(t.db, org, { name: 'Support' });
  const [course, other] = await t.db
    .insert(schema.courses)
    .values([linkCourse('Fire safety'), linkCourse('Data protection')])
    .returning();
  await t.db.insert(schema.courses).values({ organisationId: org, title: 'Draft' });
  const finished = await seedPerson(t.db, org, { status: 'active' });
  await place(sales, finished);
  await enrolled(finished, course.id, new Date());
  const waiting = await seedPerson(t.db, org, { createdAt: new Date(Date.now() - 21 * DAY) });
  await place(sales, waiting);
  const started = await seedPerson(t.db, org, { status: 'active' });
  await place(support, started);
  await enrolled(started, other.id);
});

afterAll(async () => {
  await t.close();
});

describe('GET /admin/overview for each kind of caller', () => {
  it('gives an admin every part, for the whole organisation', async () => {
    const overview = await read(admin);
    expect(overview.people).toEqual({
      state: 'ready',
      covers: { units: 'all' },
      // The four callers and two learners are active; one person was only invited.
      figures: { active: 6, invited: 1, deactivated: 0 },
    });
    expect(overview.learning).toMatchObject({
      state: 'ready',
      covers: { units: 'all' },
      figures: {
        enrolled: 2,
        completed: 1,
        completion: { enrolments: 2, completed: 1, rate: 0.5 },
      },
    });
    expect(overview.courses).toEqual({
      state: 'ready',
      covers: { units: 'all' },
      figures: { published: 2, draft: 1 },
    });
    expect(overview.overdue).toEqual({ state: 'not_built' });
    expect(overview.attention).toEqual([
      { kind: 'invited_not_signed_in', count: 1, olderThanDays: 14 },
    ]);
  });

  it('gives a manager across the organisation people and learning, never courses', async () => {
    const overview = await read(manager);
    expect(overview.people).toMatchObject({ state: 'ready', covers: { units: 'all' } });
    expect(overview.learning).toMatchObject({ state: 'ready', covers: { units: 'all' } });
    expect(overview.courses).toEqual({ state: 'not_permitted' });
  });

  it('gives a manager held over one unit only that unit, and says so', async () => {
    const overview = await read(managerOver(sales));
    expect(overview.people).toEqual({
      state: 'ready',
      covers: { units: [sales] },
      figures: { active: 1, invited: 1, deactivated: 0 },
    });
    expect(overview.learning).toMatchObject({
      covers: { units: [sales] },
      figures: { enrolled: 1, completion: { enrolments: 1, completed: 1, rate: 1 } },
    });
    expect(overview.courses).toEqual({ state: 'not_permitted' });
    expect(overview.attention).toEqual([
      { kind: 'invited_not_signed_in', count: 1, olderThanDays: 14 },
    ]);
  });

  it('tells a manager of a unit nothing about people outside it, not even a count', async () => {
    const overview = await read(managerOver(support));
    expect(overview.people).toMatchObject({ figures: { active: 1, invited: 0, deactivated: 0 } });
    expect(overview.attention).toEqual([]);
  });

  it('gives an author the courses and nothing about people or learning', async () => {
    const overview = await read(author);
    expect(overview.people).toEqual({ state: 'not_permitted' });
    expect(overview.learning).toEqual({ state: 'not_permitted' });
    expect(overview.overdue).toEqual({ state: 'not_permitted' });
    expect(overview.courses).toMatchObject({ state: 'ready' });
    expect(overview.attention).toEqual([]);
  });

  it('refuses a person with no admin role', async () => {
    const res = await overviewAs(learner)();
    expect(res.status).toBe(403);
    expect(ErrorBody.parse(res.body).error.code).toBe('forbidden');
  });
});

describe('GET /admin/overview and its period', () => {
  it('counts over the period asked for, and names its boundaries', async () => {
    const overview = Overview.parse((await overviewAs(admin)({ days: '7' })).body);
    expect(overview.period.days).toBe(7);
    expect(overview.period.to).toBe(overview.asOf);
    expect(Date.parse(overview.period.to) - Date.parse(overview.period.from)).toBe(7 * DAY);
  });

  it('refuses a period that is not on the list', async () => {
    const res = await overviewAs(admin)({ days: '31' });
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.details?.map((d) => d.path)).toEqual(['query.days']);
  });

  it('tells the browser not to keep the answer', async () => {
    const res = await overviewAs(admin)();
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('the answer kept for a short time', () => {
  it('serves a caller from memory within the minute, with the time it was read', async () => {
    const cache = keepAMinute();
    const first = await read(admin, cache);
    const added = await seedPerson(t.db, org, { status: 'active' });
    const again = await read(admin, cache);
    await t.db.delete(schema.users).where(eq(schema.users.id, added));
    expect(again).toEqual(first);
  });

  it('keeps one answer per period', async () => {
    const cache = keepAMinute();
    await read(admin, cache);
    const week = Overview.parse((await overviewAs(admin, cache)({ days: '7' })).body);
    expect(week.period.days).toBe(7);
  });

  it('never gives a caller the figures read for a caller who sees other units', async () => {
    const cache = keepAMinute();
    await read(managerOver(support), cache);
    const forSales = await read(managerOver(sales), cache);
    expect(forSales.people).toMatchObject({ covers: { units: [sales] }, figures: { invited: 1 } });
    const forAdmin = await read(admin, cache);
    expect(forAdmin.people).toMatchObject({ covers: { units: 'all' } });
  });

  it('shares an answer between callers who see the same units, in any order', async () => {
    const cache = keepAMinute();
    const first = await read(managerOver(sales, support), cache);
    const second = await read(managerOver(support, sales), cache);
    expect(second.asOf).toBe(first.asOf);
  });

  it('never gives one organisation the figures of another', async () => {
    const cache = keepAMinute();
    const otherOrg = await seedOrganisation(t.db);
    const otherAdmin = await seedPrincipal(t, otherOrg, 'admin');
    await read(admin, cache);
    const theirs = await read(otherAdmin, cache);
    expect(theirs.people).toMatchObject({ figures: { active: 1, invited: 0, deactivated: 0 } });
  });
});
