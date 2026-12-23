import { afterAll, beforeAll, expect, it } from 'vitest';
import { deactivate, seedEnrolment } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { eq } from 'drizzle-orm';
import * as schema from '../../schema.js';
import { wholeOrganisation } from '../../unit-scope.js';
import { countUnitProgress } from '../units.js';

let t: OpenTestDb;
let org: string;
let sales: string;
let north: string;
let empty: string;

const place = (orgUnitId: string, userId: string, source = 'manual') =>
  t.db.insert(schema.orgUnitMembers).values({ organisationId: org, orgUnitId, userId, source });
const change = (id: string, values: Partial<typeof schema.enrolments.$inferInsert>) =>
  t.db.update(schema.enrolments).set(values).where(eq(schema.enrolments.id, id));

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  sales = await seedUnit(t.db, org, { name: 'Sales', kind: 'division' });
  north = await seedUnit(t.db, org, { name: 'North', parentId: sales });
  empty = await seedUnit(t.db, org, { name: 'Empty' });
  const inSales = await seedEnrolment(t.db, org);
  await place(sales, inSales.userId);
  const done = await seedEnrolment(t.db, org);
  await change(done.id, { completedAt: new Date() });
  // Three placements of one person: still one enrolment of the unit.
  await place(north, done.userId);
  await place(north, done.userId, 'scim');
  await place(sales, done.userId);
  // None of these stands now.
  const removed = await seedEnrolment(t.db, org);
  await change(removed.id, { removedAt: new Date() });
  const unpublished = await seedEnrolment(t.db, org, { published: false });
  const left = await seedEnrolment(t.db, org);
  await deactivate(t.db, left.userId);
  for (const { userId } of [removed, unpublished, left]) {
    await place(north, userId);
  }
});

afterAll(async () => {
  await t.close();
});

it('counts the people of each unit and the units below it, each enrolment once', async () => {
  const countsOf = await countUnitProgress(t.db, wholeOrganisation(org), [sales, north, empty]);
  expect(countsOf(sales)).toEqual({ enrolments: 2, completed: 1 });
  expect(countsOf(north)).toEqual({ enrolments: 1, completed: 1 });
  expect(countsOf(empty)).toEqual({ enrolments: 0, completed: 0 });
});

it('counts nobody in a unit that is not, or no longer, in the scope of the caller', async () => {
  const scope = { organisationId: org, units: [north] };
  const countsOf = await countUnitProgress(t.db, scope, [sales, north]);
  expect(countsOf(sales)).toEqual({ enrolments: 0, completed: 0 });
  expect(countsOf(north)).toEqual({ enrolments: 1, completed: 1 });
});

it('counts nobody for another organisation, and asks nothing for no unit', async () => {
  const other = wholeOrganisation(await seedOrganisation(t.db));
  expect((await countUnitProgress(t.db, other, [sales]))(sales).enrolments).toBe(0);
  expect((await countUnitProgress(t.db, wholeOrganisation(org), []))(sales).enrolments).toBe(0);
});
