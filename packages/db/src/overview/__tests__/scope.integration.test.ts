import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedEnrolment } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { type UnitScope } from '../../unit-scope.js';
import { readOverview } from '../read.js';

let t: OpenTestDb;
let org: string;
let sales: string;
let north: string;
let support: string;

const place = (orgUnitId: string, userId: string, source = 'manual') =>
  t.db.insert(schema.orgUnitMembers).values({ organisationId: org, orgUnitId, userId, source });

const over = (...units: string[]): UnitScope => ({ organisationId: org, units });
const peopleOver = async (...units: string[]) =>
  (await readOverview(t.db, { organisationId: org, days: 30, people: over(...units) })).people;
const learningOver = async (...units: string[]) =>
  (await readOverview(t.db, { organisationId: org, days: 30, learning: over(...units) })).learning;

// Sales has North below it; Support stands apart. One person in each, one in no unit.
beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  sales = await seedUnit(t.db, org, { name: 'Sales', kind: 'division' });
  north = await seedUnit(t.db, org, { name: 'North', parentId: sales });
  support = await seedUnit(t.db, org, { name: 'Support' });
  const inSales = await seedPerson(t.db, org, { status: 'active' });
  await place(sales, inSales);
  const inNorth = (await seedEnrolment(t.db, org)).userId;
  await place(north, inNorth);
  // Placed by hand and by a directory, and in Sales above North: still one person.
  await place(north, inNorth, 'scim');
  await place(sales, inNorth);
  const inSupport = (await seedEnrolment(t.db, org)).userId;
  await place(support, inSupport);
  await seedEnrolment(t.db, org);
});

afterAll(async () => {
  await t.close();
});

describe('figures for a caller who holds a role over units', () => {
  it('counts the people of the unit and the units below it, each once', async () => {
    expect(await peopleOver(sales)).toEqual({ active: 2, invited: 0, deactivated: 0 });
  });

  it('counts nobody outside the units, not even as a number', async () => {
    expect(await peopleOver(north)).toEqual({ active: 1, invited: 0, deactivated: 0 });
  });

  it('counts a person once when the units held overlap', async () => {
    expect(await peopleOver(sales, north)).toEqual({ active: 2, invited: 0, deactivated: 0 });
  });

  it('counts the enrolments of the people in the units only', async () => {
    const learning = await learningOver(sales);
    expect(learning?.enrolled).toBe(1);
    expect(learning?.completion).toEqual({ enrolments: 1, completed: 0 });
  });

  it('counts nothing for a scope of no unit', async () => {
    expect(await peopleOver()).toEqual({ active: 0, invited: 0, deactivated: 0 });
    expect((await learningOver())?.enrolled).toBe(0);
  });

  it('follows a unit moved out from under the one held, from that moment', async () => {
    const moved = await seedUnit(t.db, org, { name: 'Moved', parentId: support });
    const person = await seedPerson(t.db, org, { status: 'active' });
    await place(moved, person);
    expect((await peopleOver(support))?.active).toBe(2);
    await t.db
      .update(schema.orgUnits)
      .set({ parentId: sales })
      .where(eq(schema.orgUnits.id, moved));
    expect((await peopleOver(support))?.active).toBe(1);
  });
});
