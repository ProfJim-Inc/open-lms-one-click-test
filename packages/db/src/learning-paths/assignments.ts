import { and, eq, sql } from 'drizzle-orm';
import { recordAudit, type Transaction } from '../audit.js';
import { createOnce, same } from '../create-once.js';
import { rowsOf } from '../courses/raw.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { dueColumns, dueOf, findAssignment } from './assignment-read.js';
import { missingOf, type AssignmentMissing } from './assignment-target.js';
import {
  type AssignmentRecord,
  type AssignmentTargetValues,
  type DueValues,
  type PathActor,
} from './types.js';

const { learningPathAssignments: a } = schema;

export interface NewAssignment {
  pathId: string;
  target: AssignmentTargetValues;
  due: DueValues;
}

/** `differs`: the target has the path already, with another due date; `id` is that assignment. */
export type AssignResult =
  | { status: 'created' | 'exists'; assignment: AssignmentRecord }
  | { status: 'differs'; id: string }
  | { status: AssignmentMissing | 'due_passed' };

const targetColumns = (target: AssignmentTargetValues) => ({
  kind: target.kind,
  userId: target.kind === 'person' ? target.userId : null,
  groupId: target.kind === 'group' ? target.groupId : null,
  orgUnitId: target.kind === 'unit' ? target.orgUnitId : null,
  includeDescendants: target.kind === 'unit' && target.includeDescendants,
});

async function existing(tx: Transaction, { pathId, target }: NewAssignment) {
  const columns = targetColumns(target);
  const [found] = await tx
    .select()
    .from(a)
    .where(
      and(
        eq(a.pathId, pathId),
        eq(a.kind, columns.kind),
        same(a.userId, columns.userId),
        same(a.groupId, columns.groupId),
        same(a.orgUnitId, columns.orgUnitId),
        eq(a.includeDescendants, columns.includeDescendants),
      ),
    );
  return found;
}

/** A fixed due date has to be later than the database's now. */
export async function duePassed(tx: Transaction, due: DueValues): Promise<boolean> {
  if (due.kind !== 'fixed') {
    return false;
  }
  const [{ passed }] = await rowsOf<{ passed: boolean }>(
    tx,
    sql`select ${new Date(due.at).toISOString()}::timestamptz <= now() as passed`,
  );
  return passed;
}

const sameDue = (left: DueValues, right: DueValues) =>
  JSON.stringify(left) === JSON.stringify(dueOf(dueColumns(right)));

async function answerExisting(
  tx: Transaction,
  organisationId: string,
  given: NewAssignment,
): Promise<AssignResult | undefined> {
  const found = await existing(tx, given);
  const assignment = found && (await findAssignment(tx, organisationId, found.id));
  if (!assignment) {
    return undefined;
  }
  return sameDue(assignment.due, given.due)
    ? { status: 'exists', assignment }
    : { status: 'differs', id: assignment.id };
}

// Undefined when the same assignment was there at the insert and deleted before it could be read.
async function assignOnce(
  tx: Transaction,
  actor: PathActor,
  given: NewAssignment,
): Promise<AssignResult | undefined> {
  const { organisationId } = actor;
  const { pathId, target, due } = given;
  // Asking again answers the same, also once its due date has passed.
  const already = await answerExisting(tx, organisationId, given);
  if (already) {
    return already;
  }
  const missing = await missingOf(tx, organisationId, given);
  if (missing) {
    return { status: missing };
  }
  if (await duePassed(tx, due)) {
    return { status: 'due_passed' };
  }
  const [made] = await tx
    .insert(a)
    .values({ organisationId, pathId, ...targetColumns(target), ...dueColumns(due) })
    .onConflictDoNothing()
    .returning({ id: a.id });
  if (!made) {
    return answerExisting(tx, organisationId, given);
  }
  const details = { assignmentId: made.id, kind: target.kind, due: due.kind };
  await recordAudit(tx, actor, { action: 'learning_path.assigned', targetId: pathId, details });
  const assignment = (await findAssignment(tx, organisationId, made.id)) as AssignmentRecord;
  return { status: 'created', assignment };
}

const GONE: Record<string, AssignmentMissing> = {
  learning_path_assignments_path_organisation_fk: 'path_not_found',
  learning_path_assignments_user_organisation_fk: 'target_not_found',
  learning_path_assignments_group_organisation_fk: 'target_not_found',
  learning_path_assignments_unit_organisation_fk: 'target_not_found',
};

/**
 * Gives the path to the target, and in the same transaction puts everyone it covers on the path
 * and enrols them in its courses: the insert fires the apply.
 */
export function createAssignment(
  db: Database,
  actor: PathActor,
  given: NewAssignment,
): Promise<AssignResult> {
  return createOnce(() => db.transaction((tx) => assignOnce(tx, actor, given)), GONE);
}
