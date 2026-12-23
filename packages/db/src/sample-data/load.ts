import { count, eq } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import {
  daysBefore,
  MAX_PEOPLE,
  MIN_PEOPLE,
  ORGANISATION_MADE_DAYS_AGO,
  type SampleOptions,
} from './context.js';
import { SAMPLE_ORGANISATION_ID, SAMPLE_ORGANISATION_NAME } from './ids.js';
import { SampleDataError } from './reason.js';
import { SECTIONS, type Section } from './sections.js';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export type LoadResult =
  /** It was already there, so nothing was written. `people` is how many it holds. */
  { loaded: false; people: number } | { loaded: true; counts: Record<string, number> };

// Far under the 65,535 values Postgres takes in one statement, for the widest table here.
const BATCH = 1000;

async function write(tx: Transaction, { table, rows }: Section, options: SampleOptions) {
  let written = 0;
  let batch: object[] = [];
  const flush = async (): Promise<void> => {
    if (batch.length > 0) {
      await tx.insert(table).values(batch);
      written += batch.length;
      batch = [];
    }
  };
  for (const row of rows(options)) {
    batch.push(row);
    if (batch.length === BATCH) {
      await flush();
    }
  }
  await flush();
  return written;
}

/** Refuses, with a reason that is safe to print, a people count or a day it cannot work from. */
export function checkOptions({ people, today }: SampleOptions): void {
  if (!Number.isInteger(people) || people < MIN_PEOPLE || people > MAX_PEOPLE) {
    throw new SampleDataError(`people must be a whole number from ${MIN_PEOPLE} to ${MAX_PEOPLE}`);
  }
  if (Number.isNaN(today.getTime())) {
    throw new SampleDataError('today is not a date');
  }
}

/**
 * Writes the sample organisation and everything in it, in one transaction, or nothing at all.
 * When the organisation is already there it changes nothing, whatever the options: the
 * organisation row is claimed first, and a second caller waits for the first and then finds it.
 */
export async function loadSampleData(db: Database, options: SampleOptions): Promise<LoadResult> {
  checkOptions(options);
  return db.transaction(async (tx) => {
    const claimed = await tx
      .insert(schema.organisations)
      .values({
        id: SAMPLE_ORGANISATION_ID,
        name: SAMPLE_ORGANISATION_NAME,
        createdAt: daysBefore(options.today, ORGANISATION_MADE_DAYS_AGO),
      })
      .onConflictDoNothing()
      .returning({ id: schema.organisations.id });
    if (claimed.length === 0) {
      const [held] = await tx
        .select({ people: count() })
        .from(schema.users)
        .where(eq(schema.users.organisationId, SAMPLE_ORGANISATION_ID));
      return { loaded: false, people: held.people };
    }
    const counts: Record<string, number> = {};
    for (const part of SECTIONS) {
      counts[part.name] = await write(tx, part, options);
    }
    return { loaded: true, counts };
  });
}
