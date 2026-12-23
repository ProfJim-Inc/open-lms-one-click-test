import { and, eq, sql } from 'drizzle-orm';
import { connectorSignIns } from '../schema.js';
import { type Database } from '../sign-in.js';
import { type SealedKey } from './connections.js';

const SIGN_IN_MINUTES = 10;

export interface SignInOwner {
  organisationId: string;
  userId: string;
}

/** Remembers that a person left for a provider. It replaces their last try at the same one. */
export async function startSignIn(
  db: Database,
  { organisationId, userId }: SignInOwner,
  signIn: SealedKey & { provider: string; stateHash: string },
): Promise<void> {
  const expiresAt = sql`now() + make_interval(mins => ${SIGN_IN_MINUTES})`;
  const { provider, ...rest } = signIn;
  await db
    .insert(connectorSignIns)
    .values({ organisationId, userId, provider, ...rest, expiresAt })
    .onConflictDoUpdate({
      target: [connectorSignIns.userId, connectorSignIns.provider],
      set: { ...rest, expiresAt },
    });
}

/**
 * The sign-in a person came back from. It works once, only in time, and only for the person who
 * started it, so nobody can be tricked into finishing a sign-in to somebody else's account.
 */
export async function takeSignIn(
  db: Database,
  { organisationId, userId }: SignInOwner,
  stateHash: string,
): Promise<(SealedKey & { provider: string }) | undefined> {
  const [taken] = await db
    .delete(connectorSignIns)
    .where(
      and(
        eq(connectorSignIns.organisationId, organisationId),
        eq(connectorSignIns.userId, userId),
        eq(connectorSignIns.stateHash, stateHash),
      ),
    )
    .returning({
      provider: connectorSignIns.provider,
      sealedKey: connectorSignIns.sealedKey,
      sealedWith: connectorSignIns.sealedWith,
      inTime: sql<boolean>`${connectorSignIns.expiresAt} > now()`,
    });
  if (!taken?.inTime) {
    return undefined;
  }
  const { provider, sealedKey, sealedWith } = taken;
  return { provider, sealedKey, sealedWith };
}
