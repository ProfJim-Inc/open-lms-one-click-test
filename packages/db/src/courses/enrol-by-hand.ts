import { type AuditActor, recordAudit } from '../audit.js';
import { type Database } from '../sign-in.js';
import { enrol, type EnrolResult, removeEnrolment, type RemovalResult } from './enrolments.js';

/** What the caller asks for. The organisation is the actor's own. */
export interface ByHand {
  courseId: string;
  userId: string;
}

/** Enrols one person and keeps a record of who did it, unless they were enrolled by hand before. */
export const enrolByHand = (
  db: Database,
  actor: AuditActor,
  { courseId, userId }: ByHand,
): Promise<EnrolResult> =>
  db.transaction(async (tx) => {
    const { organisationId } = actor;
    const result = await enrol(tx, { organisationId, courseId, userId });
    if (result.status === 'enrolled' && result.changed) {
      const details = { courseId };
      await recordAudit(tx, actor, { action: 'enrolment.added', targetId: userId, details });
    }
    return result;
  });

/** Takes back an enrolment made by hand, and keeps a record of who did. */
export const removeByHand = (
  db: Database,
  actor: AuditActor,
  { courseId, userId }: ByHand,
): Promise<RemovalResult> =>
  db.transaction(async (tx) => {
    const { organisationId } = actor;
    const result = await removeEnrolment(tx, { organisationId, courseId, userId });
    if ('enrolment' in result && result.changed) {
      const kept = result.status === 'kept_by_rule' ? { keptBy: result.keptBy } : {};
      const details = { courseId, ...kept };
      await recordAudit(tx, actor, { action: 'enrolment.removed', targetId: userId, details });
    }
    return result;
  });
