import { sql } from 'drizzle-orm';
import { type Transaction } from './audit.js';
import { faultOf } from './db-fault.js';
import { type Database } from './sign-in.js';

// Serialisation failure, deadlock, lock wait timed out: someone else is changing the same rows.
const BUSY = new Set(['40001', '40P01', '55P03']);

/** Whether a change failed only because of another one at the same moment, so it can be tried again. */
export function isBusy(err: unknown): boolean {
  const { code } = faultOf(err);
  return code !== undefined && BUSY.has(code);
}

/**
 * Runs one change a person asked for. It stops waiting for a lock after five seconds, so a long
 * sync cannot hold a request. Read committed, whatever the default is: each check must see what
 * was committed before its lock was granted. Inside a caller's transaction that has no effect.
 */
export function changeByHand<T>(db: Database, change: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(
    async (tx) => {
      await tx.execute(sql`set local lock_timeout = '5s'`);
      return change(tx);
    },
    { isolationLevel: 'read committed' },
  );
}
