import { sql, type SQL } from 'drizzle-orm';
import { type Database } from '../sign-in.js';

/** Rows of a hand-written statement. It casts what it returns: each driver reads types its way. */
export async function rowsOf<Row>(db: Database, query: SQL): Promise<Row[]> {
  const result = (await db.execute(query)) as unknown as { rows: Row[] };
  return result.rows;
}

/** A time as text in one fixed form, down to the microsecond, whatever the session's time zone. */
export const timeText = (column: SQL): SQL<string> =>
  sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
