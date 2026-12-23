import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ErrorBody,
  LearningSummary,
  ReportCourseList,
  UnitProgressList,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedEnrolment, seedUnit } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let w: World;
let manager: Actor;
let salesManager: Actor;
let sales: string;
let north: string;
let support: string;

async function enrolledIn(orgUnitId: string, title: string, completedAt: Date | null = null) {
  const { userId, courseId } = await seedEnrolment(w.db, w.org, { title });
  await w.db.insert(schema.orgUnitMembers).values({ organisationId: w.org, orgUnitId, userId });
  if (completedAt) {
    await w.db.update(schema.enrolments).set({ completedAt }).where(byCourse(courseId));
  }
}
const byCourse = (courseId: string) => eq(schema.enrolments.courseId, courseId);

// Sales has North below it; Support stands apart. One enrolment in each.
beforeAll(async () => {
  w = await openWorld();
  manager = await w.actor(['manager']);
  salesManager = await w.actor();
  sales = await seedUnit(w.db, w.org, { name: 'Sales', kind: 'division' });
  north = await seedUnit(w.db, w.org, { name: 'North', parentId: sales });
  support = await seedUnit(w.db, w.org, { name: 'Support' });
  await enrolledIn(sales, 'Pricing');
  await enrolledIn(north, 'Objections', new Date());
  await enrolledIn(support, 'Tickets', new Date());
  await w.db.insert(schema.roleAssignments).values({
    organisationId: w.org,
    orgUnitId: sales,
    userId: salesManager.id,
    role: 'manager',
  });
});

afterAll(async () => {
  await w.close();
});

const summaryFor = async (person: Actor, query = '') =>
  LearningSummary.parse((await person.call('get', `/progress/summary${query}`)).body);
const unitsFor = async (person: Actor, query = '') =>
  UnitProgressList.parse((await person.call('get', `/progress/units${query}`)).body).items;

describe('GET /progress/summary', () => {
  it('gives someone who reads all progress every day of the period, for everyone', async () => {
    const summary = await summaryFor(manager, '?days=7');
    expect(summary).toMatchObject({ covers: { units: 'all' }, unit: null });
    expect(summary.daily).toHaveLength(7);
    expect(summary.daily.at(-1)).toEqual({ to: summary.asOf, enrolled: 3, completed: 2 });
    expect(summary.previous).toEqual({ enrolled: 0, completed: 0 });
  });

  it('narrows to the unit asked for, and names it', async () => {
    const summary = await summaryFor(manager, `?unit=${sales}`);
    expect(summary.unit).toEqual({ id: sales, name: 'Sales' });
    expect(summary.covers).toEqual({ units: [sales] });
    expect(summary.figures).toMatchObject({ enrolled: 2, completed: 1 });
  });

  it('gives a manager of one unit only the people of that unit', async () => {
    const summary = await summaryFor(salesManager);
    expect(summary.covers).toEqual({ units: [sales] });
    expect(summary.figures.enrolled).toBe(2);
    expect(summary.daily.at(-1)).toMatchObject({ enrolled: 2, completed: 1 });
  });

  it('refuses a manager another unit, also after someone else has just read it', async () => {
    await summaryFor(manager, `?unit=${support}`);
    const res = await salesManager.call('get', `/progress/summary?unit=${support}`);
    expect(res.status).toBe(404);
    expect(ErrorBody.parse(res.body).error.code).toBe('not_found');
  });

  it('refuses a unit moved out of what a manager holds, though its answer is still kept', async () => {
    const east = await seedUnit(w.db, w.org, { name: 'East', parentId: sales });
    const read = () => salesManager.call('get', `/progress/summary?unit=${east}`);
    expect((await read()).status).toBe(200);
    const { orgUnits } = schema;
    await w.db.update(orgUnits).set({ parentId: support }).where(eq(orgUnits.id, east));
    const moved = await read();
    await w.db.delete(orgUnits).where(eq(orgUnits.id, east));
    expect(moved.status).toBe(404);
  });

  it('refuses a unit that is not an id', async () => {
    const res = await manager.call('get', '/progress/summary?unit=sales');
    expect(res.status).toBe(400);
  });
});

describe('GET /progress/units', () => {
  it('lists the units at the top, each with the people of the units below it', async () => {
    const units = await unitsFor(manager);
    expect(units).toEqual([
      { id: sales, name: 'Sales', path: [], enrolments: 2, completed: 1 },
      { id: support, name: 'Support', path: [], enrolments: 1, completed: 1 },
    ]);
  });

  it('lists the units under one unit', async () => {
    expect((await unitsFor(manager, `?parentId=${sales}`)).map((unit) => unit.name)).toEqual([
      'North',
    ]);
  });

  it('shows a manager of a unit that unit and those below it, by search too', async () => {
    expect((await unitsFor(salesManager)).map((unit) => unit.name)).toEqual(['Sales']);
    expect((await unitsFor(salesManager, '?q=o')).map((unit) => unit.name)).toEqual(['North']);
    const res = await salesManager.call('get', `/progress/units?parentId=${support}`);
    expect(res.status).toBe(404);
  });
});

describe('GET /progress/courses for one unit', () => {
  it('counts only the people of the unit and the units below it', async () => {
    const res = await manager.call('get', `/progress/courses?unit=${sales}`);
    const counts = ReportCourseList.parse(res.body).items.map((c) => [c.title, c.learners]);
    expect(Object.fromEntries(counts)).toEqual({ Pricing: 1, Objections: 1, Tickets: 0 });
  });

  it('knows no unit of another organisation', async () => {
    const theirs = await seedUnit(w.db, w.otherOrg, { name: 'Theirs' });
    expect((await manager.call('get', `/progress/courses?unit=${theirs}`)).status).toBe(404);
  });
});
