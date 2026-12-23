import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite, type Extensions } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '../schema.js';

export type TestDb = PgliteDatabase<typeof schema>;

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../migrations', import.meta.url));

export const SQLSTATE = {
  foreignKey: '23503',
  unique: '23505',
  check: '23514',
} as const;

export interface OpenTestDb {
  db: TestDb;
  close: () => Promise<void>;
}

const COPIES_FOLDER = 'TEST_DB_COPIES';
const EMPTY = 'empty.tar';
const MIGRATED = 'migrated.tar';

/** Vitest's global setup. Creating a database takes far longer than loading a copy of one. */
export async function makeTestDbCopies(): Promise<() => Promise<void>> {
  const folder = await mkdtemp(join(tmpdir(), 'lms-test-db-'));
  const client = await openTestClient(null);
  const save = async (name: string) => {
    const copy = await client.dumpDataDir('none');
    await writeFile(join(folder, name), Buffer.from(await copy.arrayBuffer()));
  };
  await save(EMPTY);
  await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
  await save(MIGRATED);
  await client.close();
  process.env[COPIES_FOLDER] = folder;
  return () => rm(folder, { recursive: true, force: true });
}

/** The client under `openTestDb`, for a test that needs other extensions or its own logger. */
export async function openTestClient(
  migrationsFolder: string | null = MIGRATIONS_FOLDER,
  extensions: Extensions = { pg_trgm },
): Promise<PGlite> {
  const copies = process.env[COPIES_FOLDER];
  const copy = migrationsFolder === MIGRATIONS_FOLDER ? MIGRATED : EMPTY;
  const loadDataDir = copies ? new Blob([await readFile(join(copies, copy))]) : undefined;
  const client = await PGlite.create({ extensions, loadDataDir });
  if (migrationsFolder) {
    await migrate(drizzle(client), { migrationsFolder });
  }
  return client;
}

/** An empty in-process Postgres. Pass a folder to stop at an earlier migration. */
export async function openTestDb(migrationsFolder: string | null = MIGRATIONS_FOLDER) {
  const client = await openTestClient(migrationsFolder);
  const db = drizzle(client, { schema });
  return { db, close: () => client.close() } satisfies OpenTestDb;
}

interface DriverError {
  code?: string;
  constraint?: string;
  message?: string;
  cause?: DriverError;
}

// Drizzle wraps driver errors, so the SQLSTATE and message may sit on the error or on its cause.
// Its own message quotes the whole failed statement, so only the cause says why it failed.
async function failureOf(action: PromiseLike<unknown>): Promise<DriverError | undefined> {
  try {
    await action;
    return undefined;
  } catch (err) {
    return err as DriverError;
  }
}

export async function sqlStateOf(action: PromiseLike<unknown>): Promise<string | undefined> {
  const failure = await failureOf(action);
  if (!failure) {
    return undefined;
  }
  return failure.code ?? failure.cause?.code ?? `no SQLSTATE: ${failure.message}`;
}

/** The constraint a refused write names: a real one, or the name a trigger raised with. */
export async function constraintOf(action: PromiseLike<unknown>): Promise<string | undefined> {
  const failure = await failureOf(action);
  if (!failure) {
    return undefined;
  }
  return failure.constraint ?? failure.cause?.constraint ?? `no constraint: ${failure.message}`;
}

export async function reasonOf(action: PromiseLike<unknown>): Promise<string | undefined> {
  const failure = await failureOf(action);
  return failure?.cause?.message ?? failure?.message;
}

let counter = 0;
const next = (): number => ++counter;

export async function seedOrganisation(db: TestDb): Promise<string> {
  const [org] = await db
    .insert(schema.organisations)
    .values({ name: `org ${next()}` })
    .returning();
  return org.id;
}

type NewPerson = typeof schema.users.$inferInsert;

export function personValues(organisationId: string, overrides: Partial<NewPerson> = {}) {
  return { organisationId, email: `person${next()}@example.test`, ...overrides };
}

export async function seedPerson(
  db: TestDb,
  organisationId: string,
  overrides: Partial<NewPerson> = {},
): Promise<string> {
  const [person] = await db
    .insert(schema.users)
    .values(personValues(organisationId, overrides))
    .returning();
  return person.id;
}

type NewUnit = typeof schema.orgUnits.$inferInsert;

export async function seedUnit(
  db: TestDb,
  organisationId: string,
  overrides: Partial<NewUnit> = {},
): Promise<string> {
  const [unit] = await db
    .insert(schema.orgUnits)
    .values({ organisationId, kind: 'team', name: `unit ${next()}`, ...overrides })
    .returning();
  return unit.id;
}

export async function seedSkill(
  db: TestDb,
  organisationId: string,
  name = `skill ${next()}`,
): Promise<string> {
  const [skill] = await db.insert(schema.skills).values({ organisationId, name }).returning();
  return skill.id;
}

export async function seedJobRole(
  db: TestDb,
  organisationId: string,
  name = `job ${next()}`,
): Promise<string> {
  const [jobRole] = await db.insert(schema.jobRoles).values({ organisationId, name }).returning();
  return jobRole.id;
}
