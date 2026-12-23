import { and, eq } from 'drizzle-orm';
import { recordAudit, type AuditActor } from '../audit.js';
import { createOnce, same } from '../create-once.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { findEnrolmentRule } from './read.js';
import { missingOf, type Missing } from './target.js';
import { type RuleOfCourse, type RuleRecord, type RuleTarget } from './types.js';

const { enrolmentRules } = schema;

export type RuleCreateResult =
  { status: 'created' | 'exists'; rule: RuleRecord } | { status: Missing };

const columnsOf = (target: RuleTarget) => ({
  kind: target.kind,
  groupId: target.kind === 'group' ? target.groupId : null,
  orgUnitId: target.kind === 'unit' ? target.orgUnitId : null,
  includeDescendants: target.kind === 'unit' && target.includeDescendants,
});

async function existingId(
  { courseId, target }: RuleOfCourse,
  db: Database,
): Promise<string | undefined> {
  const columns = columnsOf(target);
  const [found] = await db
    .select({ id: enrolmentRules.id })
    .from(enrolmentRules)
    .where(
      and(
        eq(enrolmentRules.courseId, courseId),
        eq(enrolmentRules.kind, columns.kind),
        same(enrolmentRules.groupId, columns.groupId),
        same(enrolmentRules.orgUnitId, columns.orgUnitId),
        eq(enrolmentRules.includeDescendants, columns.includeDescendants),
      ),
    );
  return found?.id;
}

const GONE: Record<string, Missing> = {
  enrolment_rules_course_organisation_fk: 'course_not_found',
  enrolment_rules_group_organisation_fk: 'target_not_found',
  enrolment_rules_unit_organisation_fk: 'target_not_found',
};

// Undefined when the same rule was there at the insert and deleted before it could be read.
function saveOnce(
  db: Database,
  actor: AuditActor,
  rule: RuleOfCourse,
): Promise<RuleCreateResult | undefined> {
  return db.transaction(async (tx) => {
    const missing = await missingOf(tx, rule);
    if (missing) {
      return { status: missing };
    }
    const { organisationId, courseId, target } = rule;
    const [made] = await tx
      .insert(enrolmentRules)
      .values({ organisationId, courseId, ...columnsOf(target) })
      .onConflictDoNothing()
      .returning({ id: enrolmentRules.id });
    if (made) {
      const details = { ruleId: made.id, kind: target.kind };
      await recordAudit(tx, actor, {
        action: 'enrolment_rule.created',
        targetId: courseId,
        details,
      });
    }
    const id = made?.id ?? (await existingId(rule, tx));
    const saved = id === undefined ? undefined : await findEnrolmentRule(tx, id);
    return saved && { status: made ? 'created' : 'exists', rule: saved };
  });
}

/**
 * Saves the rule, and in the same transaction enrols everyone it covers: the insert fires the
 * apply. Asking for a rule that is there already answers that rule and changes nothing.
 */
export function createEnrolmentRule(
  db: Database,
  actor: AuditActor,
  wanted: Omit<RuleOfCourse, 'organisationId'>,
): Promise<RuleCreateResult> {
  const rule = { ...wanted, organisationId: actor.organisationId };
  return createOnce(() => saveOnce(db, actor, rule), GONE);
}

export interface RuleToDelete {
  courseId: string;
  ruleId: string;
}

/** Deletes the rule; the delete fires the apply that takes the course from those nothing else covers. */
export function deleteEnrolmentRule(
  db: Database,
  actor: AuditActor,
  { courseId, ruleId }: RuleToDelete,
): Promise<'deleted' | 'not_found'> {
  return db.transaction(async (tx) => {
    const [gone] = await tx
      .delete(enrolmentRules)
      .where(
        and(
          eq(enrolmentRules.id, ruleId),
          eq(enrolmentRules.courseId, courseId),
          eq(enrolmentRules.organisationId, actor.organisationId),
        ),
      )
      .returning({ id: enrolmentRules.id, kind: enrolmentRules.kind });
    if (!gone) {
      return 'not_found';
    }
    const details = { ruleId: gone.id, kind: gone.kind };
    await recordAudit(tx, actor, { action: 'enrolment_rule.deleted', targetId: courseId, details });
    return 'deleted';
  });
}
