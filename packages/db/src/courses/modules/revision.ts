import { eq, sql } from 'drizzle-orm';
import { type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type CourseRow } from '../authoring.js';

const { courses } = schema;

/** Marks the modules of a course as changed, so a save from before is refused. */
export async function nextRevision(tx: Transaction, courseId: string): Promise<CourseRow> {
  const [course] = await tx
    .update(courses)
    .set({ modulesRevision: sql`${courses.modulesRevision} + 1`, updatedAt: sql`now()` })
    .where(eq(courses.id, courseId))
    .returning();
  return course;
}
