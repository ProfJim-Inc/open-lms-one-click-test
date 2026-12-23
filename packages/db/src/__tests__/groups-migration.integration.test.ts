import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders, seedLegacyPerson } from './migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  seedOrganisation,
  type OpenTestDb,
  type TestDb,
} from './test-db.js';
import * as schema from '../schema.js';

const NEW_TABLES = ['group_members', 'groups'];

// Found by name, not by number: the number changes when another migration lands first.
function lastBeforeGroups(): string {
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: { tag: string }[] };
  const groups = journal.entries.findIndex((entry) => entry.tag.endsWith('_groups'));
  return journal.entries[groups - 1].tag;
}

const upgrade = (db: TestDb) => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

async function newTables(db: TestDb): Promise<string[]> {
  const tables = await db.execute(sql`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_name in ${NEW_TABLES} order by table_name`);
  return tables.rows.map((row) => (row as { table_name: string }).table_name);
}

async function existingRows(db: TestDb) {
  const counts = await db.execute(sql`
    select (select count(*) from organisations) as organisations,
           (select count(*) from users) as users`);
  return counts.rows[0];
}

let t: OpenTestDb;

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(lastBeforeGroups()));
});

afterEach(async () => {
  await t.close();
});

afterAll(() => {
  removeMigrationFolders();
});

describe('upgrading a database that is at the migration before groups', () => {
  it('has no group tables before the upgrade', async () => {
    expect(await newTables(t.db)).toEqual([]);
  });

  it('adds the two tables empty and leaves the people who are there alone', async () => {
    const org = await seedOrganisation(t.db);
    await seedLegacyPerson(t.db, org);
    const before = await existingRows(t.db);

    await upgrade(t.db);

    expect(await newTables(t.db)).toEqual(NEW_TABLES);
    expect(await existingRows(t.db)).toEqual(before);
    expect(await t.db.select().from(schema.groups)).toEqual([]);
    expect(await t.db.select().from(schema.groupMembers)).toEqual([]);
  });

  it('lets a person who was already there join a group made after the upgrade', async () => {
    const org = await seedOrganisation(t.db);
    const person = await seedLegacyPerson(t.db, org);

    await upgrade(t.db);
    const [group] = await t.db
      .insert(schema.groups)
      .values({ organisationId: org, name: 'First aiders' })
      .returning();
    await t.db
      .insert(schema.groupMembers)
      .values({ organisationId: org, groupId: group.id, userId: person });

    expect(await t.db.select().from(schema.groupMembers)).toMatchObject([
      { groupId: group.id, userId: person, source: 'manual', sourceId: '' },
    ]);
  });
});
