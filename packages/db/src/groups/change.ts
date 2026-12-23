import { and, eq, exists, notExists, or, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { constraintOf, SQLSTATE, sqlStateOf } from './failures.js';
import { groupColumns, inOrganisation, memberCountOf, ownId, sourceOfGroup } from './read.js';
import {
  type GroupChanges,
  type GroupDeletion,
  type GroupOutcome,
  type GroupRefusal,
  type NewGroup,
} from './types.js';

const { enrolmentRules, groups, learningPathAssignments } = schema;

const MANUAL = 'manual';
const NAME_INDEX = 'groups_org_name';

const refused = (reason: GroupRefusal): GroupOutcome => ({ ok: false, refused: reason });

export function createGroup(
  db: Database,
  organisationId: string,
  given: NewGroup,
): Promise<GroupOutcome> {
  return createGroupFrom(db, organisationId, given, { source: MANUAL });
}

export async function createGroupFrom(
  db: Database,
  organisationId: string,
  given: NewGroup,
  owner: { source: 'manual' | 'scim'; sourceId?: string | null },
): Promise<GroupOutcome> {
  // No row comes back when the name is taken. Of two creates at once, the second waits for the
  // first and then finds its row, so it is told the same instead of failing.
  const [group] = await db
    .insert(groups)
    .values({ organisationId, name: given.name, description: given.description ?? null, ...owner })
    .onConflictDoNothing()
    .returning({ ...groupColumns, memberCount: sql<number>`0` });
  return group ? { ok: true, group } : refused('name_taken');
}

// Told apart only after nothing was changed: either there is no such group here, or a sync or
// rule owns it and would undo the change or make the group again.
async function whyUntouched(db: Database, organisationId: string, id: string) {
  const source = await sourceOfGroup(db, organisationId, id);
  return source === undefined ? 'not_found' : 'not_manual';
}

const ownedBy = (organisationId: string, id: string, source: string) =>
  and(inOrganisation(organisationId, id), eq(groups.source, source));

const rulesOf = (db: Database) =>
  db
    .select({ id: enrolmentRules.id })
    .from(enrolmentRules)
    .where(eq(enrolmentRules.groupId, groups.id));

const pathsOf = (db: Database) =>
  db
    .select({ id: learningPathAssignments.id })
    .from(learningPathAssignments)
    .where(eq(learningPathAssignments.groupId, groups.id));

async function whyNotDeleted(db: Database, organisationId: string, id: string) {
  const source = await sourceOfGroup(db, organisationId, id);
  if (source !== MANUAL) {
    return source === undefined ? 'not_found' : 'not_manual';
  }
  const [held] = await db
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.id, id), or(exists(rulesOf(db)), exists(pathsOf(db)))));
  // Neither: it was deleted by someone else since the delete above.
  return held ? 'in_use' : 'not_found';
}

// Postgres gives up on the whole transaction when it refuses a write. In one of its own, the
// caller's lives on and can still answer why.
const onItsOwn = <T>(db: Database, write: (tx: Database) => Promise<T>): Promise<T> =>
  db.transaction(write);

export async function updateGroup(
  db: Database,
  organisationId: string,
  id: string,
  changes: GroupChanges,
): Promise<GroupOutcome> {
  try {
    // Named here as well, so a call that changes nothing is still an update Drizzle will send.
    const [group] = await onItsOwn(db, (tx) =>
      tx
        .update(groups)
        .set({ name: changes.name, description: changes.description, updatedAt: sql`now()` })
        .where(ownedBy(organisationId, id, MANUAL))
        .returning({ ...groupColumns, memberCount: memberCountOf(ownId) }),
    );
    return group ? { ok: true, group } : refused(await whyUntouched(db, organisationId, id));
  } catch (err) {
    if (sqlStateOf(err) === SQLSTATE.unique && constraintOf(err) === NAME_INDEX) {
      return refused('name_taken');
    }
    throw err;
  }
}

/**
 * One statement: the foreign key removes every membership with the group. A table that later
 * points at groups without cascading (an enrolment rule) makes Postgres refuse, answered `in_use`.
 */
export async function deleteGroup(
  db: Database,
  organisationId: string,
  id: string,
): Promise<GroupDeletion> {
  try {
    // A group a rule or a path uses is left before the cascade, which would apply them for every
    // member.
    const gone = await onItsOwn(db, (tx) =>
      tx
        .delete(groups)
        .where(
          and(ownedBy(organisationId, id, MANUAL), notExists(rulesOf(tx)), notExists(pathsOf(tx))),
        )
        .returning({ id: groups.id }),
    );
    return gone.length > 0 ? 'deleted' : await whyNotDeleted(db, organisationId, id);
  } catch (err) {
    if (sqlStateOf(err) === SQLSTATE.foreignKey) {
      return 'in_use';
    }
    throw err;
  }
}

export async function deleteOwnedGroup(
  db: Database,
  organisationId: string,
  id: string,
  source: 'manual' | 'scim',
): Promise<boolean> {
  const gone = await db
    .delete(groups)
    .where(ownedBy(organisationId, id, source))
    .returning({ id: groups.id });
  return gone.length > 0;
}
