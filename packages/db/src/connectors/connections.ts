import { and, asc, eq, isNull, lte, or, sql } from 'drizzle-orm';
import { recordAudit, type Transaction } from '../audit.js';
import { openScene } from '../people/change.js';
import { type PeopleActor, type PeoplePolicy } from '../people/types.js';
import { connectorApps, connectorConnections, connectorRecords } from '../schema.js';
import { type Database } from '../sign-in.js';
import { appOf } from './apps.js';

export interface SealedKey {
  sealedKey: string;
  sealedWith: string;
}

/** Whose connections: one person's own, or the organisation's when no person is named. */
export interface ConnectionOwner {
  organisationId: string;
  userId?: string;
}

// The sealed key is left out on purpose: only a sync reads it.
const summary = {
  provider: connectorConnections.provider,
  problem: connectorConnections.problem,
  connectedAt: connectorConnections.connectedAt,
  lastSyncedAt: connectorConnections.lastSyncedAt,
};
export type ConnectorConnection = Pick<
  typeof connectorConnections.$inferSelect,
  keyof typeof summary
> & { records: number };

const ownedBy = ({ organisationId, userId }: ConnectionOwner) =>
  and(
    eq(connectorConnections.organisationId, organisationId),
    userId === undefined
      ? isNull(connectorConnections.userId)
      : eq(connectorConnections.userId, userId),
  );

const connectionOf = (owner: ConnectionOwner, provider: string) =>
  and(ownedBy(owner), eq(connectorConnections.provider, provider));

export async function listConnections(
  db: Database,
  owner: ConnectionOwner,
): Promise<ConnectorConnection[]> {
  const count = db.$count(
    connectorRecords,
    eq(connectorRecords.connectionId, connectorConnections.id),
  );
  return db
    .select({ ...summary, records: count })
    .from(connectorConnections)
    .where(ownedBy(owner))
    .orderBy(asc(connectorConnections.provider));
}

type NewConnection = SealedKey & { provider: string };

// The new key may open another account at the provider, so what the old one read goes, and a
// sync still running with it can no longer save.
async function putConnection(
  tx: Transaction,
  { organisationId, userId }: ConnectionOwner,
  { provider, sealedKey, sealedWith }: NewConnection,
): Promise<string> {
  const fresh = {
    sealedKey,
    sealedWith,
    problem: null,
    connectedAt: sql`now()`,
    lastSyncedAt: null,
    nextSyncAt: sql`now()`,
    syncClaim: null,
  };
  const { organisationId: org, provider: name, userId: person } = connectorConnections;
  const [{ id }] = await tx
    .insert(connectorConnections)
    .values({ organisationId, userId, provider, ...fresh })
    .onConflictDoUpdate({ target: [org, name, person], set: fresh })
    .returning({ id: connectorConnections.id });
  await tx.delete(connectorRecords).where(eq(connectorRecords.connectionId, id));
  return id;
}

/** Connects the organisation, or replaces the key of its connection. */
export function saveConnection(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  connection: NewConnection,
): Promise<'saved' | 'not_allowed'> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return 'not_allowed';
    }
    const { organisationId } = actor;
    const targetId = await putConnection(tx, { organisationId }, connection);
    const details = { provider: connection.provider };
    await recordAudit(tx, actor, { action: 'connector.connected', targetId, details });
    return 'saved';
  });
}

/** Connects a person's own account, while their organisation still has the app for it. */
export function saveOwnConnection(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  connection: NewConnection,
): Promise<'saved' | 'not_allowed' | 'no_app'> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return 'not_allowed';
    }
    const { organisationId, id: userId } = actor;
    // Held until this is saved, so an admin removing the app also finds this connection.
    const app = await tx
      .select({ id: connectorApps.id })
      .from(connectorApps)
      .where(appOf(organisationId, connection.provider))
      .for('share');
    if (app.length === 0) {
      return 'no_app';
    }
    const targetId = await putConnection(tx, { organisationId, userId }, connection);
    const details = { provider: connection.provider };
    await recordAudit(tx, actor, { action: 'connector.own_connected', targetId, details });
    return 'saved';
  });
}

export type Removal = { removed: SealedKey } | { refused: 'not_allowed' | 'not_found' };

/** Deletes the key and every record it read. The sealed key is returned, to be revoked. */
export function removeConnection(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  { provider, own }: { provider: string; own: boolean },
): Promise<Removal> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return { refused: 'not_allowed' };
    }
    const owner = { organisationId: actor.organisationId, userId: own ? actor.id : undefined };
    const [gone] = await tx
      .delete(connectorConnections)
      .where(connectionOf(owner, provider))
      .returning({
        id: connectorConnections.id,
        sealedKey: connectorConnections.sealedKey,
        sealedWith: connectorConnections.sealedWith,
      });
    if (!gone) {
      return { refused: 'not_found' };
    }
    await recordAudit(tx, actor, {
      action: own ? 'connector.own_disconnected' : 'connector.disconnected',
      targetId: gone.id,
      details: { provider },
    });
    return { removed: { sealedKey: gone.sealedKey, sealedWith: gone.sealedWith } };
  });
}

/** Makes a connection due now. One whose sync is still running is left to finish. */
export async function requestSync(
  db: Database,
  owner: ConnectionOwner,
  provider: string,
): Promise<boolean> {
  const target = connectionOf(owner, provider);
  const idle = or(
    isNull(connectorConnections.syncClaim),
    lte(connectorConnections.nextSyncAt, sql`now()`),
  );
  await db
    .update(connectorConnections)
    .set({ nextSyncAt: sql`now()` })
    .where(and(target, idle));
  const found = await db
    .select({ id: connectorConnections.id })
    .from(connectorConnections)
    .where(target);
  return found.length > 0;
}
