import { eq, sql } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { settleCourse } from '../courses/items/total.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { seedEnrolment, type SeededEnrolment } from './course-seeds.js';
import { seedItem, seedModule, type SeededModule } from './module-seeds.js';
import { type TestDb } from './test-db.js';

const { courseItems, courses, enrolments } = schema;

type NewItem = Partial<typeof courseItems.$inferInsert>;

const NO_CONTENT = { kind: null, contentUrl: null, completionRule: null, hasModules: true };

export interface InModules extends SeededEnrolment {
  module: SeededModule;
  items: string[];
}

/** A person enrolled in a published course of one module that holds these items. */
export async function seedInModules(
  db: TestDb,
  organisationId: string,
  items: NewItem[],
): Promise<InModules> {
  const enrolment = await seedEnrolment(db, organisationId, NO_CONTENT);
  const { courseId } = enrolment;
  const module = await seedModule(db, { organisationId, courseId });
  const ids: string[] = [];
  for (const [position, item] of items.entries()) {
    ids.push(await seedItem(db, module, position, item));
  }
  return { ...enrolment, module, items: ids };
}

export const hideItem = (db: Database, itemId: string) =>
  db
    .update(courseItems)
    .set({ removedAt: sql`now()`, moduleId: null })
    .where(eq(courseItems.id, itemId));

/** Changes a course's items as a save does: the locks in its order, then everyone is settled. */
export const saveItems = (
  db: Database,
  { organisationId, courseId }: Pick<InModules, 'organisationId' | 'courseId'>,
  change: (tx: Transaction) => Promise<unknown>,
) =>
  db.transaction(async (tx) => {
    await tx.execute(sql`select enrolment_rules_lock(${organisationId})`);
    await tx.select().from(courses).where(eq(courses.id, courseId)).for('update');
    await change(tx);
    await settleCourse(tx, courseId);
  });

export const finishedAt = async (db: Database, enrolmentId: string): Promise<Date | null> => {
  const [row] = await db.select().from(enrolments).where(eq(enrolments.id, enrolmentId));
  return row.completedAt;
};
