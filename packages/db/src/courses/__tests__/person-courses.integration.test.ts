import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { seedEnrolment } from '../../__tests__/course-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { orgUnitMembers } from '../../schema.js';
import { listPersonCourses } from '../person-courses.js';

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

it('shows nothing of a person who leaves the unit while it is read', async () => {
  const org = await seedOrganisation(t.db);
  const sales = await seedUnit(t.db, org, { name: 'Sales' });
  const { userId } = await seedEnrolment(t.db, org);
  await t.db
    .insert(orgUnitMembers)
    .values({ organisationId: org, orgUnitId: sales, userId, source: 'manual' });
  const read = () =>
    listPersonCourses(t.db, { scope: { organisationId: org, units: [sales] }, userId, limit: 10 });
  expect((await read())?.items).toHaveLength(1);

  // The first read says they are in the unit. They leave before the second one is sent.
  const { db } = t;
  const select = db.select.bind(db) as (fields: unknown) => unknown;
  let reads = 0;
  let left: Promise<unknown> | undefined;
  const leaving = (fields: unknown): unknown => {
    reads += 1;
    if (reads === 2) {
      left = db.delete(orgUnitMembers).where(eq(orgUnitMembers.userId, userId)).execute();
    }
    return select(fields);
  };
  const spy = vi.spyOn(db, 'select').mockImplementation(leaving as typeof db.select);
  expect(await read()).toEqual({ items: [], next: null });
  await left;
  spy.mockRestore();
  expect(await read()).toBeUndefined();
});
