import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedEnrolment } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { wholeOrganisation, type UnitScope } from '../../unit-scope.js';
import { readLearningSummary } from '../summary.js';

const DAY = 24 * 60 * 60 * 1000;
// Rows are written before the snapshot is read, so a margin keeps each side of a boundary.
const MARGIN = 60_000;
const ago = (ms: number) => new Date(Date.now() - ms);

let t: OpenTestDb;
let org: string;
let sales: string;
let north: string;
let support: string;

async function enrolledIn(unit: string, createdAt: Date, completedAt: Date | null = null) {
  const { id, userId } = await seedEnrolment(t.db, org);
  await t.db
    .update(schema.enrolments)
    .set({ createdAt, completedAt })
    .where(eq(schema.enrolments.id, id));
  await t.db.insert(schema.orgUnitMembers).values({ organisationId: org, orgUnitId: unit, userId });
}

const over = (...units: string[]): UnitScope => ({ organisationId: org, units });
const summary = (scope: UnitScope, unitId?: string, days = 7) =>
  readLearningSummary(t.db, { scope, days, unitId });

// Sales has North below it; Support stands apart.
beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  sales = await seedUnit(t.db, org, { name: 'Sales', kind: 'division' });
  north = await seedUnit(t.db, org, { name: 'North', parentId: sales });
  support = await seedUnit(t.db, org, { name: 'Support' });
  await enrolledIn(sales, ago(MARGIN), ago(MARGIN));
  await enrolledIn(north, ago(7 * DAY - MARGIN));
  await enrolledIn(north, ago(7 * DAY + MARGIN), ago(DAY + MARGIN));
  await enrolledIn(support, ago(14 * DAY - MARGIN), ago(13 * DAY));
  await enrolledIn(support, ago(14 * DAY + MARGIN));
});

afterAll(async () => {
  await t.close();
});

describe('the learning summary of a period', () => {
  it('gives each day its own counts, the last one ending at the snapshot', async () => {
    const found = await summary(wholeOrganisation(org));
    expect(found?.daily.map((day) => day.enrolled)).toEqual([1, 0, 0, 0, 0, 0, 1]);
    expect(found?.daily.map((day) => day.completed)).toEqual([0, 0, 0, 0, 0, 1, 1]);
    expect(found?.daily.at(-1)?.to).toEqual(found?.asOf);
    expect(found?.daily[0].to.getTime()).toBe((found?.from.getTime() ?? 0) + DAY);
  });

  it('adds up to the figures, with the period before beside them', async () => {
    const found = await summary(wholeOrganisation(org));
    expect(found?.learning).toMatchObject({ enrolled: 2, completed: 2 });
    expect(found?.previous).toEqual({ enrolled: 2, completed: 1 });
  });

  it('counts one unit with the units below it, and names it', async () => {
    const found = await summary(wholeOrganisation(org), sales);
    expect(found?.unit).toEqual({ id: sales, name: 'Sales' });
    expect(found?.learning.completion).toEqual({ enrolments: 3, completed: 2 });
    expect(found?.previous).toEqual({ enrolled: 1, completed: 0 });
  });
});

describe('the summary of someone who holds units only', () => {
  it('counts nobody outside them, on any day or in the period before', async () => {
    const found = await summary(over(support));
    expect(found?.learning).toMatchObject({ enrolled: 0, completed: 0 });
    expect(found?.daily.every((day) => day.enrolled + day.completed === 0)).toBe(true);
    expect(found?.previous).toEqual({ enrolled: 1, completed: 1 });
  });

  it('narrows to a unit below the one held, and never to one above or beside it', async () => {
    expect((await summary(over(sales), north))?.learning.enrolled).toBe(1);
    expect(await summary(over(north), sales)).toBeUndefined();
    expect(await summary(over(sales), support)).toBeUndefined();
  });

  it('finds no unit of another organisation', async () => {
    const other = await seedOrganisation(t.db);
    expect(await summary(wholeOrganisation(other), sales)).toBeUndefined();
  });
});
