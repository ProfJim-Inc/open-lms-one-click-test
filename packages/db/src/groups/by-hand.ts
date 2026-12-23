import { type AuditActor, type AuditEvent, recordAudit, type Transaction } from '../audit.js';
import { type GroupField } from '../audit-groups.js';
import { groups } from '../schema.js';
import { type Database } from '../sign-in.js';
import { createGroup, deleteGroup, updateGroup } from './change.js';
import { retryOnDeadlock } from './failures.js';
import { addMembersFrom, lockAndCountMembers, removeMembersFrom } from './member-changes.js';
import { inOrganisation } from './read.js';
import {
  type AddedMembers,
  type GroupChanges,
  type GroupDeletion,
  type GroupOutcome,
  type NewGroup,
  type RemovedMembers,
} from './types.js';

const MANUAL = 'manual';

/** Makes a group and keeps a record of who did. */
export const createGroupByHand = (
  db: Database,
  actor: AuditActor,
  given: NewGroup,
): Promise<GroupOutcome> =>
  db.transaction(async (tx) => {
    const outcome = await createGroup(tx, actor.organisationId, given);
    if (outcome.ok) {
      const targetId = outcome.group.id;
      await recordAudit(tx, actor, { action: 'group.created', targetId, details: {} });
    }
    return outcome;
  });

// Nobody can change the group, or put people in it, until the transaction ends.
async function locked(tx: Transaction, organisationId: string, id: string) {
  const [row] = await tx
    .select({ name: groups.name, description: groups.description })
    .from(groups)
    .where(inOrganisation(organisationId, id))
    .for('update');
  return row;
}

/** Changes a group's name or description. The record says which, if either really changed. */
export const updateGroupByHand = (
  db: Database,
  actor: AuditActor,
  id: string,
  changes: GroupChanges,
): Promise<GroupOutcome> =>
  db.transaction(async (tx) => {
    const before = await locked(tx, actor.organisationId, id);
    const outcome = await updateGroup(tx, actor.organisationId, id, changes);
    if (outcome.ok) {
      const changed = (['name', 'description'] satisfies GroupField[]).filter(
        (field) => outcome.group[field] !== before?.[field],
      );
      if (changed.length > 0) {
        await recordAudit(tx, actor, {
          action: 'group.updated',
          targetId: id,
          details: { changed },
        });
      }
    }
    return outcome;
  });

/** Deletes a group. The record keeps its name and how many people were in it. */
export const deleteGroupByHand = (
  db: Database,
  actor: AuditActor,
  id: string,
): Promise<GroupDeletion> =>
  db.transaction(async (tx) => {
    const group = await locked(tx, actor.organisationId, id);
    const members = group ? await lockAndCountMembers(tx, id) : 0;
    const outcome = await deleteGroup(tx, actor.organisationId, id);
    if (outcome === 'deleted' && group) {
      const details = { name: group.name, members: String(members) };
      await recordAudit(tx, actor, { action: 'group.deleted', targetId: id, details });
    }
    return outcome;
  });

/** One record about the group, and one about each person, so the log finds it by either. */
function membersRecords(
  groupId: string,
  personIds: string[],
  how: 'added' | 'removed',
): AuditEvent[] {
  if (personIds.length === 0) {
    return [];
  }
  const people = String(personIds.length);
  return [
    { action: `group.members_${how}`, targetId: groupId, details: { people } },
    ...personIds.map((targetId): AuditEvent => ({
      action: `group.person_${how}`,
      targetId,
      details: { groupId },
    })),
  ];
}

/** Adds people to a group by hand and records those who were not in it by hand before. */
export const addMembersByHand = (
  db: Database,
  actor: AuditActor,
  groupId: string,
  personIds: string[],
): Promise<AddedMembers | undefined> =>
  retryOnDeadlock(() =>
    db.transaction(async (tx) => {
      const answer = await addMembersFrom(tx, actor.organisationId, groupId, personIds, MANUAL);
      await recordAudit(tx, actor, membersRecords(groupId, answer?.added ?? [], 'added'));
      return answer;
    }),
  );

/** Takes people out who were added by hand, and records each, also one a sync still holds. */
export const removeMembersByHand = (
  db: Database,
  actor: AuditActor,
  groupId: string,
  personIds: string[],
): Promise<RemovedMembers | undefined> =>
  retryOnDeadlock(() =>
    db.transaction(async (tx) => {
      const outcome = await removeMembersFrom(tx, actor.organisationId, groupId, personIds, MANUAL);
      await recordAudit(tx, actor, membersRecords(groupId, outcome?.taken ?? [], 'removed'));
      return outcome?.answer;
    }),
  );
