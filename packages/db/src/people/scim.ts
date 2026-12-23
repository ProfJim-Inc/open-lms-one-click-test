import { and, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { retryOnDeadlock } from '../groups/failures.js';
import { recordAudit, type ScimActor } from '../audit.js';
import { groupMembers, groups, users } from '../schema.js';
import { type Database } from '../sign-in.js';
import { lockPeople, runStep, type AccountScene, type Held, type Step } from './change.js';
import { editStep, insertPerson, isUniqueViolation } from './edit.js';
import {
  asScimPerson,
  findScimPerson,
  login,
  type ScimAttributes,
  type ScimPerson,
} from './scim-read.js';
import { deactivate, reactivate } from './status.js';
import { type PeoplePolicy, type Refusal } from './types.js';

export class ScimPersonRefused extends Error {
  constructor(readonly reason: Refusal | 'conflict') {
    super(reason);
  }
}

// A domain refusal must undo earlier steps and their audit entries, just like a failed query.
async function apply(scene: AccountScene, target: Held, step: Step<AccountScene>) {
  const reason = await runStep(scene, target, step);
  if (reason) {
    throw new ScimPersonRefused(reason);
  }
}

async function save(scene: AccountScene, target: Held, given: ScimAttributes) {
  await apply(scene, target, editStep(given));
  await apply(scene, target, given.active ? reactivate : deactivate);
  const stored = await findScimPerson(scene.tx, scene.actor.organisationId, target.row.id);
  if (!stored) {
    throw new ScimPersonRefused('not_found');
  }
  return stored;
}

function uniqueConflict(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new ScimPersonRefused('conflict');
  }
  throw error;
}

// Only a withdrawn resource for the same identity may be restored. A matching username
// alone must never give a new directory user an old learner's sign-in or history.
async function restore(scene: AccountScene, given: ScimAttributes): Promise<Held> {
  const { tx, actor } = scene;
  const sameIdentity =
    given.externalId === null
      ? and(
          eq(login, sql`lower(${given.userName})`),
          eq(users.email, given.email),
          or(ne(users.source, 'scim'), isNull(users.sourceId)),
        )
      : and(eq(users.source, 'scim'), eq(users.sourceId, given.externalId));
  const [row] = await tx
    .update(users)
    .set({ scimDeletedAt: null })
    .where(
      and(
        eq(users.organisationId, actor.organisationId),
        isNotNull(users.scimDeletedAt),
        eq(users.status, 'deactivated'),
        sameIdentity,
      ),
    )
    .returning();
  if (!row) {
    throw new ScimPersonRefused('conflict');
  }
  await recordAudit(tx, actor, { action: 'person.restored', targetId: row.id, details: {} });
  return { row, roles: [] };
}

export function createScimPerson(
  db: Database,
  actor: ScimActor,
  policy: PeoplePolicy,
  given: ScimAttributes,
): Promise<ScimPerson> {
  return db
    .transaction(async (tx) => {
      const scene = { tx, actor, policy };
      const row = await insertPerson(tx, actor, given);
      const target = row ? { row, roles: [] } : await restore(scene, given);
      return save(scene, target, given);
    })
    .catch(uniqueConflict);
}

async function current({ tx, actor }: AccountScene, id: string): Promise<Held> {
  const [target] = await lockPeople(tx, actor.organisationId, [id]);
  if (!target || target.row.scimDeletedAt) {
    throw new ScimPersonRefused('not_found');
  }
  return target;
}

// Resolve PATCH against the locked row. A concurrent edit cannot disappear between a read
// in the HTTP handler and the update. PUT and PATCH share the same validation and writes.
export function changeScimPerson(
  db: Database,
  actor: ScimActor,
  policy: PeoplePolicy,
  id: string,
  change: (existing: ScimPerson) => ScimAttributes,
): Promise<ScimPerson> {
  return db
    .transaction(async (tx) => {
      const scene = { tx, actor, policy };
      const target = await current(scene, id);
      return save(scene, target, change(asScimPerson(target.row)));
    })
    .catch(uniqueConflict);
}

async function releaseMemberships({ tx, actor }: AccountScene, userId: string) {
  const theirs = and(
    eq(groupMembers.organisationId, actor.organisationId),
    eq(groupMembers.userId, userId),
    eq(groupMembers.source, 'scim'),
    eq(groupMembers.sourceId, ''),
  );
  // The groups first, as an edit of a group does: the delete takes the lock on enrolment rules.
  await tx
    .select({ id: groups.id })
    .from(groups)
    .where(
      inArray(groups.id, tx.select({ id: groupMembers.groupId }).from(groupMembers).where(theirs)),
    )
    .orderBy(groups.id)
    .for('update');
  const removed = await tx
    .delete(groupMembers)
    .where(theirs)
    .returning({ id: groupMembers.groupId });
  if (!removed.length) {
    return;
  }
  await tx
    .update(groups)
    .set({ updatedAt: sql`clock_timestamp()` })
    .where(
      and(
        eq(groups.organisationId, actor.organisationId),
        inArray(
          groups.id,
          removed.map((row) => row.id),
        ),
      ),
    );
  for (const { id } of removed) {
    await recordAudit(tx, actor, { action: 'group.members_removed', targetId: id, details: {} });
  }
}

export function deleteScimPerson(
  db: Database,
  actor: ScimActor,
  policy: PeoplePolicy,
  id: string,
  check?: (person: ScimPerson) => void,
) {
  return retryOnDeadlock(() =>
    db.transaction(async (tx) => {
      const scene = { tx, actor, policy };
      const target = await current(scene, id);
      check?.(asScimPerson(target.row));
      await apply(scene, target, deactivate);
      await tx
        .update(users)
        .set({ scimDeletedAt: sql`now()` })
        .where(eq(users.id, id));
      await releaseMemberships(scene, id);
      await recordAudit(tx, actor, { action: 'person.removed', targetId: id, details: {} });
    }),
  );
}
