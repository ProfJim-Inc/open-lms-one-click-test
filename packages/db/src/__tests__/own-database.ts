import { setTimeout as sleep } from 'node:timers/promises';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { faultOf } from '../db-fault.js';
import * as schema from '../schema.js';
import { MIGRATIONS_FOLDER } from './test-db.js';

const DATABASE_IN_USE = '55006';

export interface OwnDatabase {
  /** Where the new database is, migrated to the latest. */
  url: string;
  drop: () => Promise<void>;
}

/**
 * A database of its own on the test server, migrated. Files run at once, and the migrator takes no
 * lock, so two files migrating one database would both apply the first migration.
 */
export async function openOwnDatabase(serverUrl: string, prefix: string): Promise<OwnDatabase> {
  const name = `${prefix}_${crypto.randomUUID().replaceAll('-', '')}`;
  const server = new pg.Pool({ connectionString: serverUrl, max: 1 });
  await server.query(`create database "${name}"`);
  const own = new URL(serverUrl);
  own.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: own.toString(), max: 1 });
  await migrate(drizzle(pool, { schema }), { migrationsFolder: MIGRATIONS_FOLDER });
  await pool.end();
  // A closed connection takes a moment to leave the server. Dropping by force would end it with
  // an error nobody listens for, so the drop waits for it instead.
  const drop = async () => {
    for (let tries = 0; ; tries += 1) {
      const failure = await server.query(`drop database if exists "${name}"`).then(
        () => undefined,
        (err: unknown) => err,
      );
      if (failure === undefined) {
        break;
      }
      if (faultOf(failure).code !== DATABASE_IN_USE || tries >= 50) {
        throw failure;
      }
      await sleep(100);
    }
    await server.end();
  };
  return { url: own.toString(), drop };
}
