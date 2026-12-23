import { schema, type Db } from '@open-lms/db';
import { openTestDb, seedOrganisation } from '@open-lms/db/testing';
import { sql } from 'drizzle-orm';
import { afterEach, expect, it, vi } from 'vitest';
import { migrate } from '../migrate.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

it('creates extra schemas, applies migrations once and keeps data and history on rerun', async () => {
  vi.stubEnv('DB_EXTRA_SCHEMAS', 'keycloak, audit');
  const { db, close } = await openTestDb(null);
  // Both drivers use Drizzle's Postgres dialect. Only the CLI needs the node-postgres pool.
  const migrationDb = db as unknown as Db;
  const history = async () =>
    (await db.execute(sql`select * from drizzle.__drizzle_migrations order by id`)).rows;
  try {
    await migrate(migrationDb);
    const schemas = await db.execute(sql`
      select nspname from pg_namespace where nspname in ('keycloak', 'audit') order by nspname
    `);
    expect(schemas.rows).toEqual([{ nspname: 'audit' }, { nspname: 'keycloak' }]);
    const applied = await history();
    expect(applied.length).toBeGreaterThan(0);
    const id = await seedOrganisation(db);

    await migrate(migrationDb);
    expect(await history()).toEqual(applied);
    expect(await db.select().from(schema.organisations)).toMatchObject([{ id }]);
  } finally {
    await close();
  }
});

it('rejects invalid extra schemas before applying any migrations', async () => {
  vi.stubEnv('DB_EXTRA_SCHEMAS', 'bad-name');
  const { db, close } = await openTestDb(null);
  try {
    await expect(migrate(db as unknown as Db)).rejects.toThrow('DB_EXTRA_SCHEMAS');
    const result = await db.execute(sql`select to_regnamespace('drizzle') as schema`);
    expect(result.rows).toEqual([{ schema: null }]);
  } finally {
    await close();
  }
});

it('runs in a database that allows no schema besides public, and keeps data on rerun', async () => {
  vi.stubEnv('DB_ONE_SCHEMA', 'true');
  const { db, close } = await openTestDb(null);
  const migrationDb = db as unknown as Db;
  const history = async () =>
    (await db.execute(sql`select * from public.__drizzle_migrations order by id`)).rows;
  try {
    // The user of DigitalOcean's small database has only these rights.
    await db.execute(sql`create role app`);
    await db.execute(sql`grant create, usage on schema public to app`);
    await db.execute(sql`create extension pg_trgm`);
    await db.execute(sql`set role app`);
    await expect(db.execute(sql`create schema if not exists public`)).rejects.toThrow();

    await migrate(migrationDb);
    const applied = await history();
    expect(applied.length).toBeGreaterThan(0);
    const id = await seedOrganisation(db);

    await migrate(migrationDb);
    expect(await history()).toEqual(applied);
    expect(await db.select().from(schema.organisations)).toMatchObject([{ id }]);
  } finally {
    await close();
  }
});
