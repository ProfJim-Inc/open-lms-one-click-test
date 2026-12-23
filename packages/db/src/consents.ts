import { and, eq, lte, sql } from 'drizzle-orm';
import * as schema from './schema.js';
import { type Database } from './sign-in.js';

const { consentEvents, consents, users } = schema;

type ConsentEvent = typeof consentEvents.$inferSelect;

export interface ConsentAnswer {
  organisationId: string;
  userId: string;
  source: ConsentEvent['source'];
  granted: boolean;
  /** Who recorded the answer; leave it out when the learner gave it. */
  actorId?: string;
  noticeVersion: string;
}

/** Makes a recorded answer the learner's current one, unless a later answer is already current. */
export async function makeCurrentAnswer(db: Database, eventId: string): Promise<void> {
  // Built in SQL so recorded_at keeps its microseconds; a JavaScript Date would cut them to
  // milliseconds, and two answers inside one millisecond would then look equal.
  const event = db
    .select({
      organisationId: consentEvents.organisationId,
      userId: consentEvents.userId,
      source: consentEvents.source,
      granted: consentEvents.granted,
      updatedAt: consentEvents.recordedAt,
    })
    .from(consentEvents)
    .where(eq(consentEvents.id, eventId));
  await db
    .insert(consents)
    .select(event)
    .onConflictDoUpdate({
      target: [consents.userId, consents.source],
      set: { granted: sql`excluded.granted`, updatedAt: sql`excluded.updated_at` },
      // Two answers at once: the one recorded later wins, whichever commits last.
      setWhere: lte(consents.updatedAt, sql`excluded.updated_at`),
    });
}

/**
 * The one way to record a consent answer: appends it to the history and makes it the learner's
 * current answer, in one transaction. Throws if the learner is not in the organisation.
 */
export async function recordConsent(db: Database, answer: ConsentAnswer): Promise<ConsentEvent> {
  return db.transaction(async (tx) => {
    const [member] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, answer.userId), eq(users.organisationId, answer.organisationId)));
    if (!member) {
      throw new Error(`User ${answer.userId} is not in organisation ${answer.organisationId}`);
    }
    const [event] = await tx.insert(consentEvents).values(answer).returning();
    await makeCurrentAnswer(tx, event.id);
    return event;
  });
}
