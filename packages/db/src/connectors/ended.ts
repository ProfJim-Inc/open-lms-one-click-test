import { and, eq, exists } from 'drizzle-orm';
import { connectorConnections, users } from '../schema.js';
import { type Database } from '../sign-in.js';
import { type SealedKey } from './connections.js';

export interface EndedConnection extends SealedKey {
  organisationId: string;
  userId: string | null;
  provider: string;
}

/**
 * Deletes the own accounts of everyone who was deactivated or removed, with what was read from
 * them. The sealed keys are returned, to be revoked. Two servers never get the same one.
 */
export function removeEndedConnections(db: Database): Promise<EndedConnection[]> {
  const ended = db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, connectorConnections.userId), eq(users.status, 'deactivated')));
  return db.delete(connectorConnections).where(exists(ended)).returning({
    organisationId: connectorConnections.organisationId,
    userId: connectorConnections.userId,
    provider: connectorConnections.provider,
    sealedKey: connectorConnections.sealedKey,
    sealedWith: connectorConnections.sealedWith,
  });
}
