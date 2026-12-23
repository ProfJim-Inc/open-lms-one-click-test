import { sql } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { type Database } from '../sign-in.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The moment a snapshot is read at, and the start of a period that many days before it. */
export interface Moment {
  asOf: Date;
  daysBefore: (days: number) => Date;
}

/**
 * Runs every read in one read-only snapshot, so the figures agree with each other. The moment is
 * the database's clock, the one every stored time was written by, cut to the millisecond a JSON
 * time holds; each boundary is computed from it here and sent, so the answer names exactly the
 * boundaries the queries used.
 */
export function inSnapshot<T>(
  db: Database,
  read: (tx: Transaction, moment: Moment) => Promise<T>,
): Promise<T> {
  return db.transaction(
    async (tx) => {
      // As text: each driver reads number types its own way.
      const found = (await tx.execute(
        sql`select floor(extract(epoch from now()) * 1000)::bigint::text as "ms"`,
      )) as unknown as { rows: { ms: string }[] };
      const ms = Number(found.rows[0].ms);
      const asOf = new Date(ms);
      return read(tx, { asOf, daysBefore: (days) => new Date(ms - days * DAY_MS) });
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
