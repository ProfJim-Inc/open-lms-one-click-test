import { and, eq, sql } from 'drizzle-orm';
import { recordAudit, type Transaction } from '../audit.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { dueColumns, dueOf, findAssignment } from './assignment-read.js';
import { duePassed } from './assignments.js';
import { type AssignmentRecord, type DueValues, type PathActor } from './types.js';

const { learningPathAssignments: a } = schema;

export interface AssignmentOfPath {
  pathId: string;
  assignmentId: string;
}

// Before the assignment's row: an apply holds this lock while it waits for the assignments it reads,
// so taking the row first could make each wait for the other.
const lockRules = (tx: Transaction, organisationId: string) =>
  tx.execute(sql`select enrolment_rules_lock(${organisationId})`);

const ofPath = (organisationId: string, { pathId, assignmentId }: AssignmentOfPath) =>
  and(eq(a.id, assignmentId), eq(a.pathId, pathId), eq(a.organisationId, organisationId));

export type RedateResult =
  { status: 'changed'; assignment: AssignmentRecord } | { status: 'not_found' | 'due_passed' };

/** A new due date for everyone the assignment covers; the update fires the apply that redates. */
export function changeAssignmentDue(
  db: Database,
  actor: PathActor,
  change: AssignmentOfPath & { due: DueValues },
): Promise<RedateResult> {
  return db.transaction(async (tx) => {
    if (await duePassed(tx, change.due)) {
      return { status: 'due_passed' };
    }
    await lockRules(tx, actor.organisationId);
    const [updated] = await tx
      .update(a)
      .set(dueColumns(change.due))
      .where(ofPath(actor.organisationId, change))
      .returning({ id: a.id, kind: a.kind });
    if (!updated) {
      return { status: 'not_found' };
    }
    const details = { assignmentId: updated.id, kind: updated.kind, due: change.due.kind };
    await recordAudit(tx, actor, {
      action: 'learning_path.assignment_changed',
      targetId: change.pathId,
      details,
    });
    const assignment = (await findAssignment(
      tx,
      actor.organisationId,
      updated.id,
    )) as AssignmentRecord;
    return { status: 'changed', assignment };
  });
}

/** Takes the path from those only this assignment gave it to; what they did stays recorded. */
export function deleteAssignment(
  db: Database,
  actor: PathActor,
  target: AssignmentOfPath,
): Promise<'deleted' | 'not_found'> {
  return db.transaction(async (tx) => {
    await lockRules(tx, actor.organisationId);
    const [gone] = await tx
      .delete(a)
      .where(ofPath(actor.organisationId, target))
      .returning({ id: a.id, kind: a.kind, dueAt: a.dueAt, dueDays: a.dueDays });
    if (!gone) {
      return 'not_found';
    }
    const due = dueOf(gone).kind;
    await recordAudit(tx, actor, {
      action: 'learning_path.unassigned',
      targetId: target.pathId,
      details: { assignmentId: gone.id, kind: gone.kind, due },
    });
    return 'deleted';
  });
}
