import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { enrolments, learnerActivity, orgUnitMembers } from '../../schema.js';
import { wholeOrganisation, type UnitScope } from '../../unit-scope.js';
import { learningOf, teamsOf } from '../summary.js';

let t: OpenTestDb;
let org: string;
let whole: UnitScope;

beforeAll(async () => {
  t = await openTestDb();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  whole = wholeOrganisation(org);
});

afterAll(async () => {
  await t.close();
});

const over = (...units: string[]): UnitScope => ({ organisationId: org, units });

const place = (userId: string, orgUnitId: string, source = 'manual') =>
  t.db.insert(orgUnitMembers).values({ organisationId: org, userId, orgUnitId, source });

describe('teamsOf', () => {
  it('lists each unit once, by name, whoever placed the person there', async () => {
    const ada = await seedPerson(t.db, org);
    const bo = await seedPerson(t.db, org);
    const support = await seedUnit(t.db, org, { name: 'Support' });
    const sales = await seedUnit(t.db, org, { name: 'Sales' });
    await place(ada, support);
    await place(ada, sales);
    await place(ada, sales, 'hr');
    await place(bo, support);

    const teams = await teamsOf(t.db, whole, [ada, bo]);

    expect(teams.get(ada)).toEqual({
      items: [
        { id: sales, name: 'Sales' },
        { id: support, name: 'Support' },
      ],
      total: 2,
    });
    expect(teams.get(bo)).toEqual({ items: [{ id: support, name: 'Support' }], total: 1 });
  });

  it('shows the first three and says how many there are', async () => {
    const ada = await seedPerson(t.db, org);
    for (const name of ['D', 'B', 'E', 'A', 'C']) {
      await place(ada, await seedUnit(t.db, org, { name }));
    }

    const held = (await teamsOf(t.db, whole, [ada])).get(ada);

    expect(held?.items.map((team) => team.name)).toEqual(['A', 'B', 'C']);
    expect(held?.total).toBe(5);
  });

  it('tells a manager only of units inside their own, and counts only those', async () => {
    const ada = await seedPerson(t.db, org);
    const sales = await seedUnit(t.db, org, { name: 'Sales' });
    const leeds = await seedUnit(t.db, org, { name: 'Leeds', parentId: sales });
    const secret = await seedUnit(t.db, org, { name: 'A secret team' });
    await place(ada, leeds);
    await place(ada, secret);

    expect((await teamsOf(t.db, over(sales), [ada])).get(ada)).toEqual({
      items: [{ id: leeds, name: 'Leeds' }],
      total: 1,
    });
  });

  it('has no entry for a person in no unit, nor for one of another organisation', async () => {
    const loner = await seedPerson(t.db, org);
    const other = await seedOrganisation(t.db);
    const theirs = await seedPerson(t.db, other);
    const orgUnitId = await seedUnit(t.db, other);
    await t.db.insert(orgUnitMembers).values({ organisationId: other, userId: theirs, orgUnitId });

    expect((await teamsOf(t.db, whole, [loner, theirs])).size).toBe(0);
    expect((await teamsOf(t.db, whole, [])).size).toBe(0);
  });
});

describe('learningOf', () => {
  const enrol = async (
    userId: string,
    extra: Partial<typeof enrolments.$inferInsert>,
    published = true,
  ) => {
    const courseId = await seedCourse(t.db, org, { published });
    await t.db.insert(enrolments).values({ organisationId: org, userId, courseId, ...extra });
  };

  it('counts the published courses a person has now and those they completed', async () => {
    const now = new Date();
    const ada = await seedPerson(t.db, org);
    await enrol(ada, {});
    await enrol(ada, { completedAt: now });
    await enrol(ada, { completedAt: now });
    await enrol(ada, { completedAt: now, removedAt: now });
    await enrol(ada, { completedAt: now }, false);
    const bo = await seedPerson(t.db, org);
    await enrol(bo, {});

    const learning = await learningOf(t.db, whole, [ada, bo]);

    expect(learning.get(ada)).toEqual({ given: 3, done: 2, lastActiveAt: null });
    expect(learning.get(bo)).toEqual({ given: 1, done: 0, lastActiveAt: null });
  });

  it('says when a person last learned, with or without courses', async () => {
    const ada = await seedPerson(t.db, org);
    const lastActiveAt = new Date('2026-12-01T10:00:00.000Z');
    await t.db.insert(learnerActivity).values({ organisationId: org, userId: ada, lastActiveAt });

    expect((await learningOf(t.db, whole, [ada])).get(ada)).toEqual({
      given: 0,
      done: 0,
      lastActiveAt,
    });
  });

  it('has no entry for a person outside the units, or of another organisation', async () => {
    const sales = await seedUnit(t.db, org);
    const inside = await seedPerson(t.db, org);
    const outside = await seedPerson(t.db, org);
    await place(inside, sales);
    const theirs = await seedPerson(t.db, await seedOrganisation(t.db));
    const ids = [inside, outside, theirs];

    expect([...(await learningOf(t.db, over(sales), ids)).keys()]).toEqual([inside]);
    expect([...(await learningOf(t.db, whole, ids)).keys()].sort()).toEqual(
      [inside, outside].sort(),
    );
    expect((await learningOf(t.db, whole, [])).size).toBe(0);
  });
});
