import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import * as schema from './schema.js';

export { schema };
export * from './ai-provider.js';
export * from './audit.js';
export * from './mcp-settings.js';
export * from './audit-log/index.js';
export * from './ai-coach.js';
export * from './brand.js';
export * from './connectors/index.js';
export * from './consents.js';
export * from './context-policies.js';
export * from './courses/index.js';
export * from './db-fault.js';
export * from './enrolment-rules/index.js';
export * from './learning-paths/index.js';
export * from './videos/index.js';
export * from './first-admin.js';
export * from './people/index.js';
export * from './invites/index.js';
export * from './library/index.js';
export { SAMPLE_ORGANISATION_ID } from './sample-data/ids.js';
export * from './sign-in.js';
export * from './groups/index.js';
export * from './group-role-mappings.js';
export * from './scim-tokens.js';
export * from './setup.js';
export * from './org-tree-change.js';
// A role over a unit is changed from outside only through people/unit-role-changes, which first
// asks whether the actor may change the person. The unchecked functions stay in the package.
export {
  addUnitMember,
  removeUnitMember,
  type Added,
  type HeldRefusal,
  type HeldRefusalReason,
  type HeldTarget,
  type Removed,
  type RoleTarget,
} from './org-unit-held.js';
export * from './org-unit-people.js';
export * from './org-units-change.js';
export * from './org-units-delete.js';
export * from './org-units-read.js';
export * from './unit-scope.js';

export type Db = ReturnType<typeof createDb>;

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) {
    throw new Error('DATABASE_URL is not set');
  }
  return drizzle(url, { schema });
}

/** Folder with the generated SQL migrations; shipped with the package. */
export const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

/** Applies every migration that has not run yet. Safe to call on each start. */
export async function runMigrations(db: Db): Promise<void> {
  await migrate(db, { migrationsFolder });
}

/**
 * The same, for a database that allows no schema besides `public`. Drizzle's own function always
 * runs CREATE SCHEMA, which Postgres then refuses even for a schema that exists.
 */
export async function runMigrationsInPublic(db: Db): Promise<void> {
  const history = sql`public.__drizzle_migrations`;
  await db.execute(
    sql`create table if not exists ${history} (id serial primary key, hash text not null, created_at bigint)`,
  );
  const last = await db.execute<{ created_at: string }>(
    sql`select created_at from ${history} order by created_at desc limit 1`,
  );
  const lastRun = Number(last.rows[0]?.created_at ?? 0);
  await db.transaction(async (tx) => {
    for (const migration of readMigrationFiles({ migrationsFolder })) {
      if (migration.folderMillis <= lastRun) {
        continue;
      }
      for (const statement of migration.sql) {
        await tx.execute(sql.raw(statement));
      }
      await tx.execute(
        sql`insert into ${history} (hash, created_at) values (${migration.hash}, ${migration.folderMillis})`,
      );
    }
  });
}

/** Creates each schema if missing, e.g. one for Keycloak in the same database. */
export async function ensureSchemas(db: Db, names: string[]): Promise<void> {
  for (const name of names) {
    await db.execute(sql`create schema if not exists ${sql.identifier(name)}`);
  }
}

/** True when the database answers a trivial query. */
export async function ping(db: Db): Promise<boolean> {
  try {
    await db.execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}
export * from './lti/index.js';
export * from './overview/index.js';
