import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditPlanSuite, BUSY_ACTOR, loadAuditLog } from '../../__tests__/audit-plans.js';
import { MIGRATIONS_FOLDER } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { listAuditEvents } from '../index.js';

// These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

// A database of its own: rebuilding indexes on a million rows would hold up the race tests.
async function ownDatabase(name: string, connections = 4) {
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query(`drop database if exists ${name}`);
  await admin.query(`create database ${name}`);
  await admin.end();
  const own = new URL(url as string);
  own.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: own.toString(), max: connections });
  const db = drizzle(pool, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, pool };
}

async function dropDatabase(pool: pg.Pool, name: string) {
  await pool.end();
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query(`drop database if exists ${name}`);
  await admin.end();
}

if (url) {
  const name = 'audit_log_plans';
  let pool: pg.Pool;
  auditPlanSuite(
    'Postgres',
    1_000_000,
    async () => {
      const own = await ownDatabase(name);
      pool = own.pool;
      return own.db;
    },
    () => dropDatabase(pool, name),
  );
}

describe.skipIf(!url)(
  'a search that takes too long, on real Postgres',
  { timeout: 300_000 },
  () => {
    const name = 'audit_log_timeout';
    let pool: pg.Pool;
    let db: NodePgDatabase<typeof schema>;
    let org: string;

    beforeAll(async () => {
      // One connection, so the setting read afterwards is on the connection the search used.
      ({ db, pool } = await ownDatabase(name, 1));
      const made = await db.execute(
        sql`insert into organisations (name) values ('big'), ('other') returning id`,
      );
      const [mine, other] = made.rows.map((row) => row.id as string);
      org = mine;
      await loadAuditLog(db, [mine, other], 300_000);
    }, 300_000);
    afterAll(() => dropDatabase(pool, name));

    // A third of the rows by one actor, another third this action, and none both: every row of
    // one of them is read to find nothing.
    const broad = { limit: 50, actorId: BUSY_ACTOR, actions: ['person.removed'] };

    it('is refused as too broad instead of holding a connection', async () => {
      expect(await listAuditEvents(db, org, broad, { timeoutMs: 1 })).toEqual({
        refused: 'too_broad',
      });
    });

    it('leaves the connection fit for the next search, with the usual time limit', async () => {
      const outcome = await listAuditEvents(db, org, broad);
      expect(outcome).toEqual({ page: { events: [], next: null } });
      const [{ setting }] = (
        await pool.query("select current_setting('statement_timeout') as setting")
      ).rows as { setting: string }[];
      expect(setting).toBe('0');
    });
  },
);
