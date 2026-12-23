import { isDeepStrictEqual } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { recordAudit, type AuditActor, type PersonField, type Transaction } from '../audit.js';
import { expireLiveInvite } from '../invites/end.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { changePerson, openScene, refused, type AccountScene, type Step } from './change.js';
import { type ScimAttributes } from './scim-read.js';
import { toRecord } from './read.js';
import { type Outcome, type PeopleActor, type PeoplePolicy } from './types.js';

const { users } = schema;

export interface NewPerson {
  email: string;
  displayName: string | null;
}

export function createPerson(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  given: NewPerson,
): Promise<Outcome> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return refused('not_allowed');
    }
    const row = await insertPerson(tx, actor, given);
    if (!row) {
      return refused('email_taken');
    }
    return { ok: true, person: toRecord(row, []) };
  });
}

export async function insertPerson(
  tx: Transaction,
  actor: AuditActor,
  given: NewPerson | ScimAttributes,
) {
  const sync =
    'userName' in given
      ? {
          source: 'scim',
          sourceId: given.externalId,
          scimUserName: given.userName,
          scimName: given.name,
        }
      : {};
  const [row] = await tx
    .insert(users)
    .values({
      organisationId: actor.organisationId,
      email: sql`lower(${given.email})`,
      displayName: given.displayName,
      ...sync,
    })
    .onConflictDoNothing()
    .returning();
  if (row) {
    await recordAudit(tx, actor, {
      action: 'person.created',
      targetId: row.id,
      details: {},
    });
  }
  return row;
}

export interface PersonChanges {
  displayName?: string | null;
  email?: string;
}

function canLink(row: typeof users.$inferSelect) {
  return row.source === 'scim' || (row.source === 'manual' && row.sourceId === null);
}

function directoryChanges(
  row: typeof users.$inferSelect,
  given: ScimAttributes,
  changed: PersonField[],
) {
  const updates: Partial<typeof users.$inferInsert> = {};
  if (
    given.userName !== (row.scimUserName ?? row.email) ||
    (!row.scimUserName && given.email !== row.email)
  ) {
    updates.scimUserName = given.userName;
    changed.push('userName');
  }
  if (!isDeepStrictEqual(given.name, row.scimName)) {
    updates.scimName = given.name;
    changed.push('name');
  }
  if (given.externalId !== (row.source === 'scim' ? row.sourceId : null)) {
    // Do not replace a connector's identity with one from a different directory.
    if (!canLink(row)) {
      return 'not_allowed';
    }
    updates.source = 'scim';
    updates.sourceId = given.externalId;
    changed.push('externalId');
  }
  return updates;
}

// The email decides who gets the account at first sign-in. After it the sign-in provider owns it.
export function editStep(given: PersonChanges | ScimAttributes): Step<AccountScene> {
  return async ({ tx }, { row }) => {
    const changed: PersonField[] = [];
    const email = given.email?.toLowerCase();
    if (given.displayName !== undefined && given.displayName !== row.displayName) {
      changed.push('displayName');
    }
    if (email !== undefined && email !== row.email) {
      if (row.externalId !== null) {
        return 'email_fixed';
      }
      changed.push('email');
    }
    const sync = 'userName' in given ? directoryChanges(row, given, changed) : {};
    if (sync === 'not_allowed') {
      return sync;
    }
    if (changed.length === 0) {
      return undefined;
    }
    await tx
      .update(users)
      .set({
        ...sync,
        displayName: given.displayName,
        email,
      })
      .where(eq(users.id, row.id));
    await expireLiveInvite(tx, row.id, changed);
    return { action: 'person.updated', targetId: row.id, details: { changed } };
  };
}

const UNIQUE_VIOLATION = '23505';

// The driver's error, or Drizzle's around it. Syncs also have a unique username and source id.
export function isUniqueViolation(err: unknown): boolean {
  const { code, cause } = (err ?? {}) as { code?: unknown; cause?: { code?: unknown } };
  return code === UNIQUE_VIOLATION || cause?.code === UNIQUE_VIOLATION;
}

export async function updatePerson(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  id: string,
  given: PersonChanges,
): Promise<Outcome> {
  try {
    return await changePerson(db, actor, policy, id, editStep(given));
  } catch (err) {
    if (isUniqueViolation(err)) {
      return refused('email_taken');
    }
    throw err;
  }
}
