import { timingSafeEqual } from 'node:crypto';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { recordAudit } from './audit.js';
import { openScene } from './people/change.js';
import { type PeopleActor, type PeoplePolicy } from './people/types.js';
import { scimTokens } from './schema.js';
import { type Database } from './sign-in.js';

const metadata = {
  id: scimTokens.id,
  label: scimTokens.label,
  createdAt: scimTokens.createdAt,
  lastUsedAt: scimTokens.lastUsedAt,
  revokedAt: scimTokens.revokedAt,
};
export type ScimTokenMetadata = Pick<typeof scimTokens.$inferSelect, keyof typeof metadata>;

export async function listScimTokens(
  db: Database,
  organisationId: string,
): Promise<ScimTokenMetadata[]> {
  return db
    .select(metadata)
    .from(scimTokens)
    .where(eq(scimTokens.organisationId, organisationId))
    .orderBy(desc(scimTokens.createdAt), desc(scimTokens.id));
}

export function createScimToken(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  credential: { id: string; tokenHash: string; label?: string },
): Promise<ScimTokenMetadata | undefined> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return undefined;
    }
    const [created] = await tx
      .insert(scimTokens)
      .values({ ...credential, organisationId: actor.organisationId })
      .returning(metadata);
    await recordAudit(tx, actor, {
      action: 'scim_token.created',
      targetId: created.id,
      details: {},
    });
    return created;
  });
}

export function revokeScimToken(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  id: string,
): Promise<'revoked' | 'not_allowed' | 'not_found'> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return 'not_allowed';
    }
    const target = and(eq(scimTokens.organisationId, actor.organisationId), eq(scimTokens.id, id));
    const [revoked] = await tx
      .update(scimTokens)
      .set({ revokedAt: sql`clock_timestamp()` })
      .where(and(target, isNull(scimTokens.revokedAt)))
      .returning({ id: scimTokens.id });
    if (revoked) {
      await recordAudit(tx, actor, {
        action: 'scim_token.revoked',
        targetId: revoked.id,
        details: {},
      });
      return 'revoked';
    }
    // A repeat leaves both the original timestamp and its audit event alone.
    const [existing] = await tx.select({ id: scimTokens.id }).from(scimTokens).where(target);
    return existing ? 'revoked' : 'not_found';
  });
}

/** The public UUID selects a row. Only a matching digest can establish its organisation. */
export async function verifyScimToken(db: Database, id: string, digest: Buffer) {
  const selector = eq(scimTokens.id, id);
  const [row] = await db
    .select({ tokenHash: scimTokens.tokenHash, revokedAt: scimTokens.revokedAt })
    .from(scimTokens)
    .where(selector);
  const expected = row ? Buffer.from(row.tokenHash, 'hex') : Buffer.alloc(32);
  if (!timingSafeEqual(digest, expected) || !row || row.revokedAt !== null) {
    return undefined;
  }
  // Recheck revocation on the write so a concurrent revoke can still deny the request.
  const [verified] = await db
    .update(scimTokens)
    .set({ lastUsedAt: sql`clock_timestamp()` })
    .where(and(selector, isNull(scimTokens.revokedAt)))
    .returning({ id: scimTokens.id, organisationId: scimTokens.organisationId });
  return verified;
}
