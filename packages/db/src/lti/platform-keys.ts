import { asc, desc, isNull, sql } from 'drizzle-orm';
import { recordAudit } from '../audit.js';
import { openScene } from '../people/change.js';
import { type PeopleActor, type PeoplePolicy } from '../people/types.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { rowsIn } from './launches.js';

const { ltiPlatformKeys } = schema;

export type PlatformKeyRow = typeof ltiPlatformKeys.$inferSelect;
export type NewPlatformKey = Pick<PlatformKeyRow, 'kid' | 'publicJwk' | 'sealedPrivateKey'>;

/**
 * A new key is published this long before it signs, longer than tools are told to keep the key
 * set, so no tool meets a `kid` it has not had the chance to fetch.
 */
export const PUBLISH_AHEAD_SECONDS = 600;
/** A key stays in the key set this long after it last signed, far beyond a token's life. */
export const KEEP_PUBLISHED_SECONDS = 86_400;

const seconds = (value: number) => sql`make_interval(secs => ${value})`;

/** The key that signs now: the newest whose time has come and not gone. */
export async function signingPlatformKey(db: Database): Promise<PlatformKeyRow | undefined> {
  const [key] = await db
    .select()
    .from(ltiPlatformKeys)
    .where(
      sql`${ltiPlatformKeys.signsFrom} <= now()
        and (${ltiPlatformKeys.signsUntil} is null or ${ltiPlatformKeys.signsUntil} > now())`,
    )
    .orderBy(desc(ltiPlatformKeys.signsFrom))
    .limit(1);
  return key;
}

/** Every key a tool may meet: those signing now, those about to, and those recently retired. */
export function publishedPlatformKeys(db: Database): Promise<PlatformKeyRow[]> {
  return db
    .select()
    .from(ltiPlatformKeys)
    .where(
      sql`${ltiPlatformKeys.publishedUntil} is null or ${ltiPlatformKeys.publishedUntil} > now()`,
    )
    .orderBy(asc(ltiPlatformKeys.createdAt), asc(ltiPlatformKeys.kid));
}

/**
 * Stores the install's first key, signing at once: no tool has cached a key set yet. When
 * another process stored one first, nothing is written and that one is returned.
 */
export async function storeFirstPlatformKey(
  db: Database,
  key: NewPlatformKey,
): Promise<PlatformKeyRow> {
  // The conflict target is the one-open-key index, an expression Drizzle cannot name.
  await db.execute(sql`insert into lti_platform_keys (kid, public_jwk, sealed_private_key)
    values (${key.kid}, ${JSON.stringify(key.publicJwk)}::jsonb, ${key.sealedPrivateKey})
    on conflict ((true)) where signs_until is null do nothing`);
  const [current] = await db
    .select()
    .from(ltiPlatformKeys)
    .where(isNull(ltiPlatformKeys.signsUntil));
  return current;
}

/**
 * Publishes `next` now and makes it sign after `PUBLISH_AHEAD_SECONDS`; the key it follows signs
 * until then and stays published `KEEP_PUBLISHED_SECONDS` more. False when the actor may not.
 */
export function rotatePlatformKey(
  db: Database,
  actor: PeopleActor,
  policy: PeoplePolicy,
  next: NewPlatformKey,
): Promise<PlatformKeyRow | undefined> {
  return db.transaction(async (tx) => {
    if (!(await openScene(tx, actor, policy))) {
      return undefined;
    }
    // Two rotations at once would each miss the key the other just added; they take turns.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('lti_platform_keys'))`);
    // The clock, not now(): that is when the transaction began, before any wait for the lock.
    const [{ at }] = await rowsIn<{ at: string }>(
      tx,
      sql`select (clock_timestamp() + ${seconds(PUBLISH_AHEAD_SECONDS)})::text as "at"`,
    );
    const handover = sql`${at}::timestamptz`;
    await tx
      .update(ltiPlatformKeys)
      .set({
        signsUntil: sql`greatest(${handover}, ${ltiPlatformKeys.signsFrom})`,
        publishedUntil: sql`greatest(${handover}, ${ltiPlatformKeys.signsFrom}) + ${seconds(KEEP_PUBLISHED_SECONDS)}`,
      })
      .where(isNull(ltiPlatformKeys.signsUntil));
    const [stored] = await tx
      .insert(ltiPlatformKeys)
      .values({ ...next, signsFrom: handover })
      .returning();
    await recordAudit(tx, actor, { action: 'lti_key.rotated', targetId: stored.kid, details: {} });
    return stored;
  });
}
