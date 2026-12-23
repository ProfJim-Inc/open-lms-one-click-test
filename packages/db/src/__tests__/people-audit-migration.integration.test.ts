import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders, seedLegacyPerson } from './migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  reasonOf,
  seedOrganisation,
  type OpenTestDb,
  type TestDb,
} from './test-db.js';
import { recordAudit } from '../audit.js';
import { listPeople } from '../people/read.js';
import * as schema from '../schema.js';
import { wholeOrganisation } from '../unit-scope.js';

interface Journal {
  entries: { tag: string; when: number }[];
}
const journal = JSON.parse(
  readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
) as Journal;

// Found by position, not by name: the number of the audit migration moves when others land first.
const auditAt = journal.entries.findIndex((entry) => entry.tag.endsWith('_audit_events'));
const LAST_BEFORE_AUDIT = journal.entries[auditAt - 1].tag;

const upgrade = (db: TestDb) => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

const names = async (db: TestDb, query: ReturnType<typeof sql>): Promise<string[]> => {
  const { rows } = await db.execute(query);
  return (rows as { name: string }[]).map((row) => row.name).sort();
};
const tables = (db: TestDb) =>
  names(db, sql`select tablename as name from pg_tables where schemaname = 'public'`);
const indexesOn = (db: TestDb, table: string) =>
  names(db, sql`select indexname as name from pg_indexes where tablename = ${table}`);
const triggersOn = (db: TestDb, table: string) =>
  names(
    db,
    sql`select tgname as name from pg_trigger
        where tgrelid = ${table}::regclass and not tgisinternal`,
  );

let t: OpenTestDb;

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE_AUDIT));
});

afterEach(async () => {
  await t.close();
});

afterAll(() => {
  removeMigrationFolders();
});

describe('upgrading a database that already has every migration before the audit records', () => {
  it('starts from the migration right before the audit records', () => {
    expect(auditAt).toBeGreaterThan(0);
    expect(
      journal.entries.slice(auditAt, auditAt + 2).map((entry) => entry.tag.replace(/^\d+_/, '')),
    ).toEqual(['audit_events', 'people_search']);
  });

  it('starts without the audit table and with the old people index', async () => {
    expect(await tables(t.db)).not.toContain('audit_events');
    expect(await indexesOn(t.db, 'users')).toContain('users_org_display_name');
  });

  it('adds the audit table with its indexes and the triggers that keep it append-only', async () => {
    const org = await seedOrganisation(t.db);
    const person = await seedLegacyPerson(t.db, org);

    await upgrade(t.db);

    expect(await tables(t.db)).toContain('audit_events');
    expect(await indexesOn(t.db, 'audit_events')).toEqual(
      expect.arrayContaining([
        'audit_events_org_newest',
        'audit_events_org_target',
        'audit_events_pkey',
      ]),
    );
    expect(await triggersOn(t.db, 'audit_events')).toEqual([
      'audit_events_no_change',
      'audit_events_no_truncate',
    ]);
    await t.db.transaction((tx) =>
      recordAudit(
        tx,
        { id: person, organisationId: org, requestId: 'req-1' },
        { action: 'person.created', targetId: person, details: {} },
      ),
    );
    const change = t.db.update(schema.auditEvents).set({ action: 'person.updated' });
    expect(await reasonOf(change)).toMatch(/append-only/);
  });

  it('swaps the people indexes, adds the search extension and keeps the people', async () => {
    const org = await seedOrganisation(t.db);
    await seedLegacyPerson(t.db, org, { displayName: 'Ada Lovelace', email: 'ada@example.test' });
    await seedLegacyPerson(t.db, org, { displayName: null, email: 'grace@example.test' });

    await upgrade(t.db);

    const indexes = await indexesOn(t.db, 'users');
    expect(indexes).toEqual(
      expect.arrayContaining(['users_org_sort_name', 'users_org_status_sort_name', 'users_search']),
    );
    expect(indexes).not.toContain('users_org_display_name');
    expect(
      await names(t.db, sql`select extname as name from pg_extension where extname = 'pg_trgm'`),
    ).toEqual(['pg_trgm']);
    const everyone = await listPeople(t.db, wholeOrganisation(org), { limit: 10 });
    expect(everyone.people.map((person) => person.email)).toEqual([
      'ada@example.test',
      'grace@example.test',
    ]);
    const found = await listPeople(t.db, wholeOrganisation(org), { limit: 10, search: 'lovel' });
    expect(found.people.map((person) => person.email)).toEqual(['ada@example.test']);
  });
});

describe('the migration journal', () => {
  // The migrator skips a migration whose time is not later than the last one it applied.
  it('gives every migration a later time than the one before it', () => {
    const outOfOrder = journal.entries.filter(
      (entry, at) => at > 0 && entry.when <= journal.entries[at - 1].when,
    );

    expect(outOfOrder.map((entry) => entry.tag)).toEqual([]);
  });
});
