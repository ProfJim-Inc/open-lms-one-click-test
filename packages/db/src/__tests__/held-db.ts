import { type PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../schema.js';
import { type TestDb } from './test-db.js';

export interface HeldDb {
  /** The same database, through a connection that lets one call through and holds the next. */
  db: TestDb;
  /** Settles once a second call is waiting, so a rival change can land in the gap. */
  holding: Promise<void>;
  release: () => void;
}

/**
 * PGlite runs one statement at a time, so a gap between two statements of one function is the
 * only place another change can land. This opens that gap on purpose. A function that answers
 * from one statement or one transaction never reaches it.
 */
export function heldAfterFirstCall(db: TestDb): HeldDb {
  const client = (db as unknown as { $client: PGlite }).$client;
  let release!: () => void;
  let reached!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const holding = new Promise<void>((resolve) => (reached = resolve));
  let calls = 0;
  const pass = async <T>(call: () => Promise<T>): Promise<T> => {
    calls += 1;
    if (calls > 1) {
      reached();
      await gate;
    }
    return call();
  };
  const held = new Proxy(client, {
    get(target, key) {
      const value = Reflect.get(target, key) as unknown;
      if (typeof value !== 'function') {
        return value;
      }
      const bound = (value as (...args: unknown[]) => unknown).bind(target);
      if (key === 'query' || key === 'exec' || key === 'transaction') {
        return (...args: unknown[]) => pass(() => bound(...args) as Promise<unknown>);
      }
      return bound;
    },
  });
  return { db: drizzle(held, { schema }), holding, release };
}
