import { and, asc, eq, exists, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import {
  connectorConnections,
  connectorRecords,
  users,
  type CONNECTOR_PROBLEMS,
} from '../schema.js';
import { type Database } from '../sign-in.js';
import { type SealedKey } from './connections.js';

/** Longer than a sync may run, so a second server only takes over from one that died. */
export const SYNC_LEASE_MINUTES = 30;
const SYNC_EVERY_MINUTES = 60;
const ROWS_PER_INSERT = 1000;

export type ConnectorProblem = (typeof CONNECTOR_PROBLEMS)[number];
export type NewConnectorRecord = Omit<
  typeof connectorRecords.$inferInsert,
  'connectionId' | 'organisationId'
>;

export interface DueConnection extends SealedKey {
  id: string;
  organisationId: string;
  /** Whose own account it is; null for the organisation's. */
  userId: string | null;
  provider: string;
  claim: string;
}

const inMinutes = (minutes: number) => sql`now() + make_interval(mins => ${minutes})`;

const held = ({ id, claim }: DueConnection) =>
  and(eq(connectorConnections.id, id), eq(connectorConnections.syncClaim, claim));

// The account of someone who was deactivated is not read any more.
const stillWanted = (db: Database) =>
  or(
    isNull(connectorConnections.userId),
    exists(
      db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, connectorConnections.userId), ne(users.status, 'deactivated'))),
    ),
  );

/** Takes the connection that has waited longest, so that no other server syncs it too. */
export async function claimDueConnection(db: Database): Promise<DueConnection | undefined> {
  const claim = crypto.randomUUID();
  const due = db
    .select({ id: connectorConnections.id })
    .from(connectorConnections)
    .where(and(lte(connectorConnections.nextSyncAt, sql`now()`), stillWanted(db)))
    .orderBy(asc(connectorConnections.nextSyncAt))
    .limit(1)
    .for('update', { skipLocked: true });
  const [taken] = await db
    .update(connectorConnections)
    .set({ syncClaim: claim, nextSyncAt: inMinutes(SYNC_LEASE_MINUTES) })
    .where(eq(connectorConnections.id, sql`(${due})`))
    .returning({
      id: connectorConnections.id,
      organisationId: connectorConnections.organisationId,
      userId: connectorConnections.userId,
      provider: connectorConnections.provider,
      sealedKey: connectorConnections.sealedKey,
      sealedWith: connectorConnections.sealedWith,
    });
  return taken && { ...taken, claim };
}

// What is for people without an account here is not kept: nobody could see it.
async function forPeopleHere(
  tx: Transaction,
  organisationId: string,
  records: readonly NewConnectorRecord[],
): Promise<NewConnectorRecord[]> {
  const people = await tx
    .select({ email: users.email })
    .from(users)
    .where(eq(users.organisationId, organisationId));
  const here = new Set(people.map(({ email }) => `email:${email}`));
  return records.filter(({ allowedPrincipals }) =>
    allowedPrincipals.some((name) => !name.startsWith('email:') || here.has(name)),
  );
}

/**
 * Replaces everything the connection holds with one complete read, in one step. False, with
 * nothing changed, when it was disconnected, connected again or taken over meanwhile.
 */
export function saveSync(
  db: Database,
  connection: DueConnection,
  read: readonly NewConnectorRecord[],
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const finished = await tx
      .update(connectorConnections)
      .set({
        problem: null,
        lastSyncedAt: sql`now()`,
        nextSyncAt: inMinutes(SYNC_EVERY_MINUTES),
        syncClaim: null,
      })
      .where(held(connection))
      .returning({ id: connectorConnections.id });
    if (finished.length === 0) {
      return false;
    }
    const { id: connectionId, organisationId } = connection;
    await tx.delete(connectorRecords).where(eq(connectorRecords.connectionId, connectionId));
    const records = await forPeopleHere(tx, organisationId, read);
    for (let start = 0; start < records.length; start += ROWS_PER_INSERT) {
      const rows = records.slice(start, start + ROWS_PER_INSERT);
      // A record that moves between pages while they are read can come twice.
      await tx
        .insert(connectorRecords)
        .values(rows.map((row) => ({ ...row, connectionId, organisationId })))
        .onConflictDoNothing();
    }
    return true;
  });
}

/** Notes why a sync failed and keeps the records. Without `retry` it waits for the admin. */
export async function failSync(
  db: Database,
  connection: DueConnection,
  problem: ConnectorProblem,
  retry: boolean,
): Promise<void> {
  await db
    .update(connectorConnections)
    .set({
      problem,
      nextSyncAt: retry ? inMinutes(SYNC_EVERY_MINUTES) : null,
      syncClaim: null,
    })
    .where(held(connection));
}

/** Stores the same provider key sealed with the install's new key. */
export async function resealKey(
  db: Database,
  connection: DueConnection,
  { sealedKey, sealedWith }: SealedKey,
): Promise<void> {
  await db.update(connectorConnections).set({ sealedKey, sealedWith }).where(held(connection));
}
