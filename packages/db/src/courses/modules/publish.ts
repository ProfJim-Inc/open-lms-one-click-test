import { and, eq, sql } from 'drizzle-orm';
import { type AuditActor, recordAudit, type Transaction } from '../../audit.js';
import * as schema from '../../schema.js';
import { type Database } from '../../sign-in.js';
import { type CourseRow, type PublishResult } from '../authoring.js';
import { settleCourse } from '../items/total.js';
import { readModules } from './read.js';
import { canBePublished, closedItem } from './values.js';

const { courses } = schema;

/**
 * Holds a course whose items may change, to the end. The enrolment rules lock comes first, as
 * `settleCourse` asks: a rule being applied takes the two in this order.
 */
export async function holdForItems(
  tx: Transaction,
  organisationId: string,
  courseId: string,
): Promise<CourseRow | undefined> {
  await tx.execute(sql`select enrolment_rules_lock(${organisationId})`);
  const [course] = await tx
    .select()
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.organisationId, organisationId)))
    .for('update');
  return course;
}

/** Publishes a course made of modules, once every item in it can be opened. */
export const publishModules = (
  db: Database,
  actor: AuditActor,
  courseId: string,
): Promise<PublishResult> =>
  db.transaction(async (tx) => {
    const held = await holdForItems(tx, actor.organisationId, courseId);
    if (!held) {
      return { status: 'not_found' };
    }
    const { modules } = await readModules(tx, held);
    const closed = held.hasModules && closedItem(modules);
    if (closed) {
      return { status: 'not_openable', item: closed };
    }
    if (!held.hasModules || !canBePublished(modules)) {
      return { status: 'not_launchable' };
    }
    const [course] = await tx
      .update(courses)
      .set({ published: true, updatedAt: sql`now()` })
      .where(eq(courses.id, courseId))
      .returning();
    if (!held.published) {
      await recordAudit(tx, actor, {
        action: 'course.published',
        targetId: courseId,
        details: {},
      });
    }
    // Items may have been added or taken out since people last learned here.
    await settleCourse(tx, courseId);
    return { status: 'updated', course };
  });
