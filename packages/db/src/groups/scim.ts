import { sql } from 'drizzle-orm';
import { recordAudit, type ScimActor, type Transaction } from '../audit.js';
import { type GroupField } from '../audit-groups.js';
import { groups } from '../schema.js';
import { type Database } from '../sign-in.js';
import { createGroupFrom, deleteOwnedGroup } from './change.js';
import { constraintOf, retryOnDeadlock, SQLSTATE, sqlStateOf } from './failures.js';
import { addMembersFrom, lockAndCountMembers, removeMembersFrom } from './member-changes.js';
import { inOrganisation } from './read.js';
import { memberDelta, type ScimMemberEdit } from './scim-delta.js';
import { findScimGroup, scimHolds, type ScimGroup } from './scim-read.js';

export type { ScimMemberEdit };

export interface ScimGroupChanges {
  name?: string;
  sourceId?: string | null;
  members: ScimMemberEdit[];
}

type Refusal = 'not_found' | 'not_owned' | 'conflict' | 'invalid_member' | 'in_use';

// A refusal can come after part of a bulk add was written. Throw across the transaction
// boundary so the whole request, including its audit records, is rolled back.
export class ScimGroupRefused extends Error {
  constructor(readonly reason: Refusal) {
    super(reason);
  }
}

async function saved(tx: Transaction, organisationId: string, id: string) {
  const group = await findScimGroup(tx, organisationId, id);
  if (!group) {
    throw new ScimGroupRefused('not_found');
  }
  return group;
}

async function changeMembers(
  tx: Transaction,
  actor: ScimActor,
  id: string,
  edits: ScimMemberEdit[],
): Promise<boolean> {
  if (!edits.length) {
    return false;
  }
  const { organisationId } = actor;
  const current = await scimHolds(tx, organisationId, id);
  const { add, remove, added, removed } = memberDelta(current, edits);
  if (add.length) {
    const result = await addMembersFrom(tx, organisationId, id, add, 'scim');
    if (!result || result.notAdded.length) {
      throw new ScimGroupRefused('invalid_member');
    }
  }
  if (remove.length) {
    await removeMembersFrom(tx, organisationId, id, remove, 'scim');
  }
  if (added > 0) {
    const details = { people: String(added) };
    await recordAudit(tx, actor, { action: 'group.members_added', targetId: id, details });
  }
  if (removed > 0) {
    const details = { people: String(removed) };
    await recordAudit(tx, actor, { action: 'group.members_removed', targetId: id, details });
  }
  return added + removed > 0;
}

export function createScimGroup(
  db: Database,
  actor: ScimActor,
  given: { name: string; sourceId?: string | null; memberIds: string[] },
): Promise<ScimGroup> {
  return retryOnDeadlock(() =>
    db.transaction(async (tx) => {
      const created = await createGroupFrom(tx, actor.organisationId, given, {
        source: 'scim',
        sourceId: given.sourceId,
      });
      if (!created.ok) {
        throw new ScimGroupRefused('conflict');
      }
      const { id } = created.group;
      await recordAudit(tx, actor, { action: 'group.created', targetId: id, details: {} });
      if (given.memberIds.length) {
        await changeMembers(tx, actor, id, [{ op: 'add', ids: given.memberIds }]);
      }
      return saved(tx, actor.organisationId, id);
    }),
  );
}

function groupMetadata(row: typeof groups.$inferSelect, changes: ScimGroupChanges) {
  const name = changes.name ?? row.name;
  if (row.source !== 'scim' && (name !== row.name || typeof changes.sourceId === 'string')) {
    throw new ScimGroupRefused('not_owned');
  }
  // A replacement omitting externalId clears only our own mapping.
  const sourceId =
    row.source === 'scim' && changes.sourceId !== undefined ? changes.sourceId : row.sourceId;
  const changed: GroupField[] = [
    ...(name === row.name ? [] : (['name'] as const)),
    ...(sourceId === row.sourceId ? [] : (['externalId'] as const)),
  ];
  return changed.length > 0 ? { values: { name, sourceId }, changed } : undefined;
}

type VersionCheck = (row: ScimGroup) => void;

// Read memberships only after acquiring the group lock so the version includes queued edits.
async function lockGroup(tx: Transaction, org: string, id: string, check?: VersionCheck) {
  const [row] = await tx.select().from(groups).where(inOrganisation(org, id)).for('update');
  if (!row) {
    throw new ScimGroupRefused('not_found');
  }
  if (check) {
    check(await saved(tx, org, id));
  }
  return row;
}

async function editGroup(
  tx: Transaction,
  actor: ScimActor,
  id: string,
  changes: ScimGroupChanges,
  check?: VersionCheck,
): Promise<ScimGroup> {
  const row = await lockGroup(tx, actor.organisationId, id, check);
  const metadata = groupMetadata(row, changes);
  const changed = await changeMembers(tx, actor, id, changes.members);
  if (metadata || changed) {
    await tx
      .update(groups)
      .set({ ...metadata?.values, updatedAt: sql`clock_timestamp()` })
      .where(inOrganisation(actor.organisationId, id));
  }
  if (metadata) {
    const details = { changed: metadata.changed };
    await recordAudit(tx, actor, { action: 'group.updated', targetId: id, details });
  }
  return saved(tx, actor.organisationId, id);
}

export async function changeScimGroup(
  db: Database,
  actor: ScimActor,
  id: string,
  changes: ScimGroupChanges,
  check?: VersionCheck,
): Promise<ScimGroup> {
  try {
    return await retryOnDeadlock(() =>
      db.transaction((tx) => editGroup(tx, actor, id, changes, check)),
    );
  } catch (err) {
    const index = constraintOf(err);
    if (
      sqlStateOf(err) === SQLSTATE.unique &&
      (index === 'groups_org_name' || index === 'groups_org_source_source_id')
    ) {
      throw new ScimGroupRefused('conflict');
    }
    throw err;
  }
}

export async function deleteScimGroup(
  db: Database,
  actor: ScimActor,
  id: string,
  check?: VersionCheck,
): Promise<void> {
  try {
    await retryOnDeadlock(() =>
      db.transaction(async (tx) => {
        const { name } = await lockGroup(tx, actor.organisationId, id, check);
        const members = await lockAndCountMembers(tx, id);
        if (!(await deleteOwnedGroup(tx, actor.organisationId, id, 'scim'))) {
          throw new ScimGroupRefused('not_owned');
        }
        const details = { name, members: String(members) };
        await recordAudit(tx, actor, { action: 'group.deleted', targetId: id, details });
      }),
    );
  } catch (err) {
    if (sqlStateOf(err) === SQLSTATE.foreignKey) {
      throw new ScimGroupRefused('in_use');
    }
    throw err;
  }
}
