import { and, asc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { connectorConnections, connectorRecords, users } from '../schema.js';
import { type Database } from '../sign-in.js';

/** Who may read a record can change at the source, so an old read is not shown. */
const SHOWN_FOR_HOURS = 24;

export interface ReadableRecord {
  provider: string;
  kind: (typeof connectorRecords.$inferSelect)['kind'];
  id: string;
  title: string;
  url: string | null;
}

const readable = and(
  gt(connectorConnections.lastSyncedAt, sql`now() - make_interval(hours => ${SHOWN_FOR_HOURS})`),
  // A provider that is down for an hour changes nothing; a key it refuses does.
  or(
    isNull(connectorConnections.problem),
    inArray(connectorConnections.problem, ['unavailable', 'app_refused']),
  ),
);

/** How a person is named on the records of their own account. */
export const personPrincipal = (userId: string): string => `user:${userId.toLowerCase()}`;

const names = and(
  eq(connectorRecords.organisationId, users.organisationId),
  sql`${connectorRecords.allowedPrincipals} && array['email:' || ${users.email}, 'user:' || ${users.id}]`,
);

/**
 * The records one person may read at the source: those of the organisation's connections, matched
 * by the email they have here now, and those of their own accounts.
 */
export async function readableRecords(
  db: Database,
  { organisationId, userId, limit }: { organisationId: string; userId: string; limit: number },
): Promise<ReadableRecord[]> {
  return db
    .select({
      provider: connectorConnections.provider,
      kind: connectorRecords.kind,
      id: connectorRecords.externalId,
      title: connectorRecords.title,
      url: connectorRecords.url,
    })
    .from(users)
    .innerJoin(connectorRecords, names)
    .innerJoin(
      connectorConnections,
      and(
        eq(connectorConnections.id, connectorRecords.connectionId),
        // Whatever a record says, what came from someone's own account is theirs alone.
        or(isNull(connectorConnections.userId), eq(connectorConnections.userId, users.id)),
      ),
    )
    .where(
      and(
        eq(users.organisationId, organisationId),
        eq(users.id, userId),
        ne(users.status, 'deactivated'),
        readable,
      ),
    )
    .orderBy(
      asc(connectorRecords.kind),
      asc(connectorRecords.title),
      asc(connectorRecords.externalId),
    )
    .limit(limit);
}
