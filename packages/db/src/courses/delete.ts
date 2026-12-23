import { and, eq, exists, notExists } from 'drizzle-orm';
import { type AuditActor, recordAudit } from '../audit.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { isForeignKeyViolation } from './paging.js';

const { courses, enrolments } = schema;

export type CourseDeleteResult = 'deleted' | 'not_found' | 'has_enrolments';

/** Only a course nobody was ever enrolled in goes; anything else would erase what people did. */
export async function deleteCourse(
  db: Database,
  actor: AuditActor,
  id: string,
): Promise<CourseDeleteResult> {
  const mine = and(eq(courses.id, id), eq(courses.organisationId, actor.organisationId));
  const enrolled = db
    .select({ id: enrolments.id })
    .from(enrolments)
    .where(eq(enrolments.courseId, courses.id));
  try {
    const deleted = await db.transaction(async (tx) => {
      const gone = await tx
        .delete(courses)
        .where(and(mine, notExists(enrolled)))
        .returning({ name: courses.title });
      for (const details of gone) {
        await recordAudit(tx, actor, { action: 'course.deleted', targetId: id, details });
      }
      return gone.length > 0;
    });
    if (deleted) {
      return 'deleted';
    }
  } catch (err) {
    // An enrolment added while this ran: the foreign key refuses the delete.
    if (!isForeignKeyViolation(err)) {
      throw err;
    }
  }
  const [left] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(mine, exists(enrolled)));
  return left ? 'has_enrolments' : 'not_found';
}
