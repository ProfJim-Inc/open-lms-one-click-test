import { eq } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import * as schema from '../schema.js';

const { attempts, enrolments } = schema;

/** Whether anyone has opened the course. Lock its row first, so nobody can while this decides. */
export async function isCourseStarted(tx: Transaction, courseId: string): Promise<boolean> {
  const started = await tx
    .select({ id: attempts.id })
    .from(attempts)
    .innerJoin(enrolments, eq(enrolments.id, attempts.enrolmentId))
    .where(eq(enrolments.courseId, courseId))
    .limit(1);
  return started.length > 0;
}
