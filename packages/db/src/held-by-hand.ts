import { and, eq } from 'drizzle-orm';
import { recordAudit, type AuditActor, type AuditEvent, type Transaction } from './audit.js';
import { changeByHand, isBusy } from './change-by-hand.js';
import { faultOf, FOREIGN_KEY_VIOLATION } from './db-fault.js';
import { orgUnits, users } from './schema.js';
import { type Database } from './sign-in.js';

export const MANUAL = 'manual';

export type HeldRefusalReason =
  | 'unit_not_found'
  | 'person_not_found'
  /** A deactivated person is given nothing new. */
  | 'deactivated'
  /** Nothing to remove: not placed there, or not holding that role there. */
  | 'not_held'
  /** Only a sync or a sign-in group put it there; it has to be removed at its source. */
  | 'held_by_source'
  /** Someone else is changing the same unit or person right now; it can be tried again. */
  | 'busy';

export interface HeldRefusal {
  refused: HeldRefusalReason;
  /** With `held_by_source`: which sources. */
  sources?: string[];
}

export interface Added {
  /** False when it was already there by hand. */
  created: boolean;
  source: string;
  at: Date;
}

export interface Removed {
  /** What still puts the person there, or gives them the role, after the row made by hand is gone. */
  remainingSources: string[];
}

export interface HeldTarget {
  unitId: string;
  userId: string;
}

async function targetRefusal(
  tx: Transaction,
  organisationId: string,
  { unitId, userId }: HeldTarget,
): Promise<HeldRefusal | undefined> {
  const [unit] = await tx
    .select({ id: orgUnits.id })
    .from(orgUnits)
    .where(and(eq(orgUnits.id, unitId), eq(orgUnits.organisationId, organisationId)));
  if (!unit) {
    return { refused: 'unit_not_found' };
  }
  // Locked until the write is committed, so nobody is deactivated between the check and the write.
  const [person] = await tx
    .select({ status: users.status })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.organisationId, organisationId)))
    .for('share');
  if (!person) {
    return { refused: 'person_not_found' };
  }
  return person.status === 'deactivated' ? { refused: 'deactivated' } : undefined;
}

function refusalOf(err: unknown): HeldRefusal {
  if (isBusy(err)) {
    return { refused: 'busy' };
  }
  // Otherwise the unit or the person was deleted between the check and the write.
  const { code, constraint } = faultOf(err);
  if (code !== FOREIGN_KEY_VIOLATION) {
    throw err;
  }
  return { refused: constraint?.includes('_user_') ? 'person_not_found' : 'unit_not_found' };
}

export function removal(deleted: boolean, remainingSources: string[]): Removed | HeldRefusal {
  if (deleted) {
    return { remainingSources };
  }
  return remainingSources.length > 0
    ? { refused: 'held_by_source', sources: remainingSources }
    : { refused: 'not_held' };
}

export type When = { at: Date } | undefined;

// A removal at the same moment can take the row between the insert that found it and the read.
async function writtenOrFound(insert: () => Promise<When>, read: () => Promise<When>) {
  for (let tries = 0; tries < 3; tries += 1) {
    const created = await insert();
    const row = created ?? (await read());
    if (row) {
      return { created: created !== undefined, source: MANUAL, at: row.at };
    }
  }
  throw new Error('the row made by hand was removed again each time it was written');
}

export async function heldChange<T>(
  db: Database,
  change: (tx: Transaction) => Promise<T | HeldRefusal>,
): Promise<T | HeldRefusal> {
  try {
    return await changeByHand(db, change);
  } catch (err) {
    return refusalOf(err);
  }
}

export interface Writing {
  target: HeldTarget;
  /** What is recorded when the row is new; finding it there already is no change. */
  event: AuditEvent;
  insert: (tx: Transaction) => Promise<When>;
  read: (tx: Transaction) => Promise<When>;
}

// The check and the write in one transaction: what the check found still holds at the write.
export const writeHeld = (
  db: Database,
  actor: AuditActor,
  { target, event, insert, read }: Writing,
) =>
  heldChange<Added>(db, async (tx) => {
    const refusal = await targetRefusal(tx, actor.organisationId, target);
    if (refusal) {
      return refusal;
    }
    const added = await writtenOrFound(
      () => insert(tx),
      () => read(tx),
    );
    if (added.created) {
      await recordAudit(tx, actor, event);
    }
    return added;
  });
