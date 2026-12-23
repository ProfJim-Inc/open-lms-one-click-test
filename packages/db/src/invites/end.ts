import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { personInvites } from '../schema.js';

/** Live: neither cancelled nor accepted. It may have run out, which a new link mends. */
export const isLive = and(isNull(personInvites.cancelledAt), isNull(personInvites.acceptedAt));

const liveOf = (userId: string) => and(eq(personInvites.userId, userId), isLive);

/** Ends the person's invite for good. A later one is a new row. */
export async function cancelLiveInvite(tx: Transaction, userId: string): Promise<void> {
  await tx
    .update(personInvites)
    .set({ cancelledAt: sql`now()` })
    .where(liveOf(userId));
}

/**
 * A link went to the address the person had then, and must not open for whoever reads mail there
 * once the address is changed. The invite stays, so it can be sent again to the new one. The hash
 * is replaced by one no link has: the link is dead whatever two clocks say about the time.
 */
export async function expireLiveInvite(
  tx: Transaction,
  userId: string,
  changed: readonly string[],
): Promise<void> {
  if (!changed.includes('email')) {
    return;
  }
  await tx
    .update(personInvites)
    .set({
      expiresAt: sql`now()`,
      tokenHash: sql`encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex')`,
    })
    .where(liveOf(userId));
}

/**
 * Marks the invite the person was waiting on as accepted, at their first sign-in. One that ran
 * out is left as it is: they did not come in through it. Answers its id, or nothing.
 */
export async function acceptLiveInvite(
  tx: Transaction,
  userId: string,
): Promise<string | undefined> {
  const [accepted] = await tx
    .update(personInvites)
    .set({ acceptedAt: sql`now()` })
    .where(and(liveOf(userId), gt(personInvites.expiresAt, sql`now()`)))
    .returning({ id: personInvites.id });
  return accepted?.id;
}
