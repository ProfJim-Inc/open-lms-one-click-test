import { and, asc, eq, isNotNull, sql } from 'drizzle-orm';
import { recordAudit, type Transaction } from '../audit.js';
import { openScene } from '../people/change.js';
import { type PeopleActor, type PeoplePolicy } from '../people/types.js';
import { connectorApps, connectorConnections } from '../schema.js';
import { type Database } from '../sign-in.js';
import { type SealedKey } from './connections.js';

export interface SavedApp extends SealedKey {
  provider: string;
  clientId: string;
}

/** When the app the admin saw was saved; null for none. Left out, nothing is compared. */
export type SeenApp = Date | null | undefined;

export const appOf = (organisationId: string, provider: string) =>
  and(eq(connectorApps.organisationId, organisationId), eq(connectorApps.provider, provider));

/** The apps an organisation set up, with how many people use each. Never the secret. */
export async function listApps(db: Database, organisationId: string) {
  const { lastSyncedAt } = connectorConnections;
  const theirs = and(
    eq(connectorConnections.organisationId, connectorApps.organisationId),
    eq(connectorConnections.provider, connectorApps.provider),
    isNotNull(connectorConnections.userId),
  );
  return db
    .select({
      provider: connectorApps.provider,
      clientId: connectorApps.clientId,
      savedAt: connectorApps.savedAt,
      people: db.$count(connectorConnections, theirs),
      lastSyncedAt:
        sql<Date | null>`(select max(${lastSyncedAt}) from ${connectorConnections} where ${theirs})`.mapWith(
          lastSyncedAt,
        ),
    })
    .from(connectorApps)
    .where(eq(connectorApps.organisationId, organisationId))
    .orderBy(asc(connectorApps.provider));
}
export type ConnectorApp = Awaited<ReturnType<typeof listApps>>[number];

export async function findApp(
  db: Database,
  organisationId: string,
  provider: string,
): Promise<SavedApp | undefined> {
  const [app] = await db
    .select({
      provider: connectorApps.provider,
      clientId: connectorApps.clientId,
      sealedKey: connectorApps.sealedKey,
      sealedWith: connectorApps.sealedWith,
    })
    .from(connectorApps)
    .where(appOf(organisationId, provider));
  return app;
}

// JavaScript keeps milliseconds and the database more, so the times are compared here.
async function isAsSeen(
  tx: Transaction,
  organisationId: string,
  provider: string,
  seen: SeenApp,
): Promise<boolean> {
  if (seen === undefined) {
    return true;
  }
  const [app] = await tx
    .select({ savedAt: connectorApps.savedAt })
    .from(connectorApps)
    .where(appOf(organisationId, provider))
    .for('update');
  return app?.savedAt.getTime() === seen?.getTime();
}

/** Saves the app, or replaces it. People stay connected: a new secret works for them too. */
export function saveApp(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  { provider, ...app }: SavedApp,
  seen?: SeenApp,
): Promise<'saved' | 'not_allowed' | 'changed'> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return 'not_allowed';
    }
    if (!(await isAsSeen(tx, actor.organisationId, provider, seen))) {
      return 'changed';
    }
    const [saved] = await tx
      .insert(connectorApps)
      .values({ organisationId: actor.organisationId, provider, ...app })
      .onConflictDoUpdate({
        target: [connectorApps.organisationId, connectorApps.provider],
        set: { ...app, savedAt: sql`now()` },
        // Someone else added one after the look above, which had no row to hold on to.
        setWhere: seen === null ? sql`false` : undefined,
      })
      .returning({ id: connectorApps.id });
    if (!saved) {
      return 'changed';
    }
    await recordAudit(tx, actor, {
      action: 'connector_app.saved',
      targetId: saved.id,
      details: { provider },
    });
    return 'saved';
  });
}

/** Removes the app and every person's connection made through it, which cannot work without it. */
export function removeApp(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  provider: string,
  seen?: SeenApp,
): Promise<'removed' | 'not_allowed' | 'not_found' | 'changed'> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return 'not_allowed';
    }
    if (!(await isAsSeen(tx, actor.organisationId, provider, seen))) {
      return 'changed';
    }
    const [removed] = await tx
      .delete(connectorApps)
      .where(appOf(actor.organisationId, provider))
      .returning({ id: connectorApps.id });
    if (!removed) {
      return 'not_found';
    }
    await tx
      .delete(connectorConnections)
      .where(
        and(
          eq(connectorConnections.organisationId, actor.organisationId),
          eq(connectorConnections.provider, provider),
          isNotNull(connectorConnections.userId),
        ),
      );
    await recordAudit(tx, actor, {
      action: 'connector_app.removed',
      targetId: removed.id,
      details: { provider },
    });
    return 'removed';
  });
}

/** Stores the same app secret sealed with the install's new key, unless it changed meanwhile. */
export async function resealApp(
  db: Database,
  organisationId: string,
  old: SavedApp,
  next: SealedKey,
): Promise<void> {
  await db
    .update(connectorApps)
    .set({ sealedKey: next.sealedKey, sealedWith: next.sealedWith })
    .where(and(appOf(organisationId, old.provider), eq(connectorApps.sealedKey, old.sealedKey)));
}
