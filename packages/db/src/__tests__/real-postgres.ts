import { setTimeout as sleep } from 'node:timers/promises';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { faultOf } from '../db-fault.js';
import * as schema from '../schema.js';
import { MIGRATIONS_FOLDER } from './test-db.js';

const DATABASE_IN_USE = '55006';

export interface RealPostgres {
  db: NodePgDatabase<typeof schema>;
  pool: pg.Pool;
  close: () => Promise<void>;
}

// A closed connection takes a moment to leave the server, so the drop waits for it.
async function dropOnceFree(server: pg.Pool, database: string): Promise<void> {
  for (let tries = 0; ; tries += 1) {
    try {
      await server.query(`drop database if exists "${database}"`);
      return;
    } catch (failure) {
      if (faultOf(failure).code !== DATABASE_IN_USE || tries >= 50) {
        throw failure;
      }
      await sleep(100);
    }
  }
}

/**
 * A database of its own on the server at `url`, migrated, with several connections. When it cannot
 * be set up, nothing of it is left behind and the reason is thrown.
 */
export async function openRealPostgres(
  url: string,
  prefix: string,
  migrationsFolder = MIGRATIONS_FOLDER,
): Promise<RealPostgres> {
  const database = `${prefix}_${crypto.randomUUID().replaceAll('-', '')}`;
  const own = new URL(url);
  own.pathname = `/${database}`;
  const server = new pg.Pool({ connectionString: url, max: 1 });
  const pool = new pg.Pool({ connectionString: own.toString(), max: 12 });
  const db = drizzle(pool, { schema });

  const close = async (): Promise<void> => {
    try {
      await pool.end();
      await dropOnceFree(server, database);
    } finally {
      await server.end();
    }
  };

  try {
    await server.query(`create database "${database}"`);
    await migrate(db, { migrationsFolder });
  } catch (failure) {
    // The first failure is the one to tell: a server that is not there cannot be cleaned up either.
    await close().catch(() => undefined);
    throw failure;
  }
  return { db, pool, close };
}
