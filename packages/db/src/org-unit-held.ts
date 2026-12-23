import { and, eq } from 'drizzle-orm';
import { recordAudit, type AuditActor } from './audit.js';
import {
  heldChange,
  MANUAL,
  removal,
  writeHeld,
  type Added,
  type HeldRefusal,
  type HeldTarget,
  type Removed,
} from './held-by-hand.js';
import { orgUnitMembers, roleAssignments } from './schema.js';
import { type Database } from './sign-in.js';

export {
  type Added,
  type HeldRefusal,
  type HeldRefusalReason,
  type HeldTarget,
  type Removed,
} from './held-by-hand.js';

/** Places a person in a unit by hand. Placing them again changes nothing. */
export function addUnitMember(
  db: Database,
  actor: AuditActor,
  target: HeldTarget,
): Promise<Added | HeldRefusal> {
  const { unitId: orgUnitId, userId } = target;
  const row = { orgUnitId, userId, source: MANUAL };
  const mine = and(
    eq(orgUnitMembers.orgUnitId, orgUnitId),
    eq(orgUnitMembers.userId, userId),
    eq(orgUnitMembers.source, MANUAL),
  );
  return writeHeld(db, actor, {
    target,
    event: { action: 'unit.member_added', targetId: userId, details: { unitId: orgUnitId } },
    insert: async (tx) => {
      const rows = await tx
        .insert(orgUnitMembers)
        .values({ organisationId: actor.organisationId, ...row })
        .onConflictDoNothing()
        .returning({ at: orgUnitMembers.createdAt });
      return rows[0];
    },
    read: async (tx) => {
      const rows = await tx
        .select({ at: orgUnitMembers.createdAt })
        .from(orgUnitMembers)
        .where(mine);
      return rows[0];
    },
  });
}

/** Removes the place a person was given by hand. A place a sync gave them is not touched. */
export function removeUnitMember(
  db: Database,
  actor: AuditActor,
  { unitId, userId }: HeldTarget,
): Promise<Removed | HeldRefusal> {
  const theirs = and(
    eq(orgUnitMembers.organisationId, actor.organisationId),
    eq(orgUnitMembers.orgUnitId, unitId),
    eq(orgUnitMembers.userId, userId),
  );
  return heldChange(db, async (tx) => {
    const deleted = await tx
      .delete(orgUnitMembers)
      .where(and(theirs, eq(orgUnitMembers.source, MANUAL)))
      .returning({ source: orgUnitMembers.source });
    if (deleted.length > 0) {
      const details = { unitId };
      await recordAudit(tx, actor, { action: 'unit.member_removed', targetId: userId, details });
    }
    const left = await tx
      .select({ source: orgUnitMembers.source })
      .from(orgUnitMembers)
      .where(theirs);
    return removal(
      deleted.length > 0,
      left.map((row) => row.source),
    );
  });
}

export interface RoleTarget extends HeldTarget {
  role: string;
}

/** Gives a person a role over a unit by hand. Giving it again changes nothing. */
export function giveUnitRole(
  db: Database,
  actor: AuditActor,
  target: RoleTarget,
): Promise<Added | HeldRefusal> {
  const { unitId: orgUnitId, userId, role } = target;
  const row = { orgUnitId, userId, role, source: MANUAL };
  const mine = and(
    eq(roleAssignments.orgUnitId, orgUnitId),
    eq(roleAssignments.userId, userId),
    eq(roleAssignments.role, role),
    eq(roleAssignments.source, MANUAL),
  );
  return writeHeld(db, actor, {
    target,
    event: { action: 'unit.role_given', targetId: userId, details: { unitId: orgUnitId, role } },
    insert: async (tx) => {
      const rows = await tx
        .insert(roleAssignments)
        .values({ organisationId: actor.organisationId, ...row })
        .onConflictDoNothing()
        .returning({ at: roleAssignments.createdAt });
      return rows[0];
    },
    read: async (tx) => {
      const rows = await tx
        .select({ at: roleAssignments.createdAt })
        .from(roleAssignments)
        .where(mine);
      return rows[0];
    },
  });
}

/** Removes a role over a unit that was given by hand. What another source gave is not touched. */
export function removeUnitRole(
  db: Database,
  actor: AuditActor,
  { unitId, userId, role }: RoleTarget,
): Promise<Removed | HeldRefusal> {
  const theirs = and(
    eq(roleAssignments.organisationId, actor.organisationId),
    eq(roleAssignments.orgUnitId, unitId),
    eq(roleAssignments.userId, userId),
    eq(roleAssignments.role, role),
  );
  return heldChange(db, async (tx) => {
    const deleted = await tx
      .delete(roleAssignments)
      .where(and(theirs, eq(roleAssignments.source, MANUAL)))
      .returning({ source: roleAssignments.source });
    if (deleted.length > 0) {
      const details = { unitId, role };
      await recordAudit(tx, actor, { action: 'unit.role_removed', targetId: userId, details });
    }
    const left = await tx
      .select({ source: roleAssignments.source })
      .from(roleAssignments)
      .where(theirs);
    return removal(
      deleted.length > 0,
      left.map((row) => row.source),
    );
  });
}
