import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCourse, seedEnrolment } from '../../../__tests__/course-seeds.js';
import { seedItem, seedModule, storedModules } from '../../../__tests__/module-seeds.js';
import {
  openTestDb,
  seedOrganisation,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';

const { attempts, courseItems } = schema;

const NO_CONTENT = { published: false, kind: null, contentUrl: null, completionRule: null };

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

describe('an attempt at an item', () => {
  async function started() {
    const enrolment = await seedEnrolment(t.db, org, NO_CONTENT);
    const module = await seedModule(t.db, { organisationId: org, courseId: enrolment.courseId });
    const itemId = await seedItem(t.db, module);
    const add = (values: Partial<typeof attempts.$inferInsert>) =>
      t.db
        .insert(attempts)
        .values({ organisationId: org, enrolmentId: enrolment.id, ...values })
        .returning();
    await add({});
    return { module, itemId, add };
  }

  it('stands beside the one at the course, once for each item', async () => {
    const { module, itemId, add } = await started();
    const other = await seedItem(t.db, module, 1);
    expect(await sqlStateOf(add({ itemId, number: 2 }))).toBeUndefined();
    expect(await sqlStateOf(add({ itemId: other, number: 3 }))).toBeUndefined();
    expect(await sqlStateOf(add({ itemId, number: 4 }))).toBe(SQLSTATE.unique);
  });

  it('never takes the first number, which is the course', async () => {
    const { itemId, add } = await started();
    expect(await sqlStateOf(add({ itemId, number: 1 }))).toBe(SQLSTATE.check);
  });

  it('keeps its item from being deleted, but not from being removed', async () => {
    const { itemId, add } = await started();
    await add({ itemId, number: 2 });
    const mine = eq(courseItems.id, itemId);
    expect(await sqlStateOf(t.db.delete(courseItems).where(mine))).toBe(SQLSTATE.foreignKey);
    const removed = t.db
      .update(courseItems)
      .set({ moduleId: null, removedAt: new Date() })
      .where(mine);
    expect(await sqlStateOf(removed)).toBeUndefined();
  });

  it('goes with its organisation', async () => {
    const elsewhere = await seedOrganisation(t.db);
    const enrolment = await seedEnrolment(t.db, elsewhere);
    const courseId = await seedCourse(t.db, elsewhere, NO_CONTENT);
    const itemId = await seedItem(
      t.db,
      await seedModule(t.db, { organisationId: elsewhere, courseId }),
    );
    const mine = { organisationId: elsewhere, enrolmentId: enrolment.id };
    await t.db.insert(attempts).values([mine, { ...mine, itemId, number: 2 }]);
    const gone = t.db.delete(schema.organisations).where(eq(schema.organisations.id, elsewhere));
    expect(await sqlStateOf(gone)).toBeUndefined();
    expect(await storedModules.itemsOf(t.db, courseId)).toEqual([]);
  });
});
