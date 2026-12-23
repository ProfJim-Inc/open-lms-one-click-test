import { type ContextSource } from '@open-lms/contracts';
import { schema, type Database } from '@open-lms/db';
import { and, eq } from 'drizzle-orm';

const { consents } = schema;

export interface LearnerKey {
  organisationId: string;
  userId: string;
}

export interface ConsentRow {
  source: ContextSource;
  granted: boolean;
  updatedAt: Date;
}

const ofLearner = (key: LearnerKey) =>
  and(eq(consents.organisationId, key.organisationId), eq(consents.userId, key.userId));

/** The sources the learner currently says yes to, in that organisation only. */
export async function findGrantedSources(db: Database, key: LearnerKey): Promise<ContextSource[]> {
  const rows = await db
    .select({ source: consents.source })
    .from(consents)
    .where(and(ofLearner(key), eq(consents.granted, true)));
  return rows.map((row) => row.source);
}

/** The learner's current answers in that organisation, one per source they have answered. */
export function findConsents(db: Database, key: LearnerKey): Promise<ConsentRow[]> {
  return db
    .select({ source: consents.source, granted: consents.granted, updatedAt: consents.updatedAt })
    .from(consents)
    .where(ofLearner(key));
}
