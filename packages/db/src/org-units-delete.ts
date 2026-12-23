import { and, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { recordAudit, type AuditActor, type Transaction } from './audit.js';
import { changeTree, type UnitInUse, type UnitRefusal } from './org-tree-change.js';
import {
  enrolmentRules,
  groupRoleMappings,
  learningPathAssignments,
  orgUnitMembers,
  orgUnits,
  roleAssignments,
} from './schema.js';
import { type Database } from './sign-in.js';

const child = alias(orgUnits, 'child');

export interface UnitDeleted {
  deleted: true;
}

async function usesOf(tx: Transaction, id: string): Promise<UnitInUse> {
  const [uses] = await tx
    .select({
      children: sql<number>`(select count(*)::int from ${orgUnits} ${child}
        where ${eq(child.parentId, id)})`,
      members: sql<number>`(select count(distinct ${sql`${orgUnitMembers.userId}`})::int
        from ${orgUnitMembers} where ${eq(orgUnitMembers.orgUnitId, id)})`,
      roles: sql<number>`(select count(*)::int from ${roleAssignments}
        where ${eq(roleAssignments.orgUnitId, id)})`,
      mappings: sql<number>`(select count(*)::int from ${groupRoleMappings}
        where ${eq(groupRoleMappings.orgUnitId, id)})`,
      rules: sql<number>`(select count(*)::int from ${enrolmentRules}
        where ${eq(enrolmentRules.orgUnitId, id)})`,
      paths: sql<number>`(select count(distinct ${sql`${learningPathAssignments.pathId}`})::int
        from ${learningPathAssignments} where ${eq(learningPathAssignments.orgUnitId, id)})`,
    })
    .from(orgUnits)
    .where(eq(orgUnits.id, id));
  return uses;
}

/**
 * Deletes a unit made by hand that nothing hangs on. A unit with units under it, people in it,
 * roles or sign-in mappings over it, or enrolment rules or learning paths set on it is refused with
 * the counts. Nothing is removed along with it.
 */
export function deleteUnit(
  db: Database,
  actor: AuditActor,
  id: string,
): Promise<UnitDeleted | UnitRefusal> {
  const { organisationId } = actor;
  return changeTree(db, async (tx) => {
    // Locked before counting: what is added to it at this moment waits, then finds no unit.
    const [current] = await tx
      .select({ source: orgUnits.source, name: orgUnits.name })
      .from(orgUnits)
      .where(and(eq(orgUnits.id, id), eq(orgUnits.organisationId, organisationId)))
      .for('update');
    if (!current) {
      return { refused: 'not_found' };
    }
    if (current.source !== 'manual') {
      return { refused: 'synced', source: current.source };
    }
    const inUse = await usesOf(tx, id);
    if (Object.values(inUse).some((count) => count > 0)) {
      return { refused: 'in_use', inUse };
    }
    await tx.delete(orgUnits).where(eq(orgUnits.id, id));
    const details = { name: current.name };
    await recordAudit(tx, actor, { action: 'unit.deleted', targetId: id, details });
    return { deleted: true };
  });
}
