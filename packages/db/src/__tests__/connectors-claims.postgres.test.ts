import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER } from './test-db.js';
import { claimDueConnection } from '../connectors/index.js';
import * as schema from '../schema.js';

// The in-process database has one connection, so only a real Postgres can show two servers at
// once. org-tree-races.postgres.test.ts fails CI when TEST_POSTGRES_URL is missing.
const url = process.env.TEST_POSTGRES_URL;
const CONNECTIONS = 12;

describe.skipIf(!url)('servers looking for work at once, on real Postgres', () => {
  const database = `connector_claims_${crypto.randomUUID().replaceAll('-', '')}`;
  let server: pg.Pool;
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;

  beforeAll(async () => {
    server = new pg.Pool({ connectionString: url, max: 1 });
    await server.query(`create database "${database}"`);
    const own = new URL(url ?? '');
    own.pathname = `/${database}`;
    pool = new pg.Pool({ connectionString: own.toString(), max: 8 });
    // The forced drop below ends idle connections, which the pool reports as an error.
    pool.on('error', () => undefined);
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  });

  afterAll(async () => {
    await pool.end();
    await server.query(`drop database if exists "${database}" with (force)`);
    await server.end();
  });

  it('never gives two of them the same connection', async () => {
    const names = Array.from({ length: CONNECTIONS }, (_, i) => ({ name: `org ${i}` }));
    const orgs = await db.insert(schema.organisations).values(names).returning();
    await db.insert(schema.connectorConnections).values(
      orgs.map(({ id }) => ({
        organisationId: id,
        provider: 'hubspot',
        sealedKey: 'sealed',
        sealedWith: 'k1',
      })),
    );
    const looks = Array.from({ length: CONNECTIONS * 3 }, () => claimDueConnection(db));
    const taken = (await Promise.all(looks)).flatMap((due) => (due ? [due.id] : []));
    expect(new Set(taken).size).toBe(taken.length);
    expect(taken.length).toBeGreaterThan(1);
  });
});
