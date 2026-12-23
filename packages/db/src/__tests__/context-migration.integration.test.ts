import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders, seedLegacyPerson } from './migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  seedOrganisation,
  seedSkill,
  sqlStateOf,
  type OpenTestDb,
  type TestDb,
} from './test-db.js';
import * as schema from '../schema.js';

const LAST_BEFORE_CONTEXT = '0005_shiny_ulik';
const NEW_TABLES = ['consents', 'context_policies'];

const upgrade = (db: TestDb) => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

async function existingRows(db: TestDb) {
  const counts = await db.execute(sql`
    select (select count(*) from organisations) as organisations,
           (select count(*) from users) as users,
           (select count(*) from learner_profiles) as learner_profiles,
           (select count(*) from learner_skill_levels) as learner_skill_levels`);
  return counts.rows[0];
}

async function seedLearner(db: TestDb) {
  const org = await seedOrganisation(db);
  const person = await seedLegacyPerson(db, org);
  const skillId = await seedSkill(db, org);
  await db.insert(schema.learnerProfiles).values({ userId: person, organisationId: org });
  await db
    .insert(schema.learnerSkillLevels)
    .values({ organisationId: org, userId: person, skillId, level: 2, source: 'assessment' });
  return { org, person };
}

let t: OpenTestDb;

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE_CONTEXT));
});

afterEach(async () => {
  await t.close();
});

afterAll(() => {
  removeMigrationFolders();
});

describe('upgrading a database that already has learners and profiles', () => {
  it('adds the two tables empty and leaves every existing row alone', async () => {
    await seedLearner(t.db);
    const before = await existingRows(t.db);

    await upgrade(t.db);

    expect(await existingRows(t.db)).toEqual(before);
    const tables = await t.db.execute(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_name in ${NEW_TABLES} order by table_name`);
    expect(tables.rows.map((row) => (row as { table_name: string }).table_name)).toEqual(
      NEW_TABLES,
    );
    const rows = await t.db.execute(sql`
      select (select count(*) from consents) + (select count(*) from context_policies) as rows`);
    expect(Number((rows.rows[0] as { rows: unknown }).rows)).toBe(0);
  });

  it('lets an existing learner consent and an existing organisation set a policy', async () => {
    const { org, person } = await seedLearner(t.db);

    await upgrade(t.db);

    const consent = await sqlStateOf(
      t.db
        .insert(schema.consents)
        .values({ organisationId: org, userId: person, source: 'crm', granted: true }),
    );
    const policy = await sqlStateOf(
      t.db
        .insert(schema.contextPolicies)
        .values({ organisationId: org, itemId: randomUUID(), allowedFields: ['skills'] }),
    );
    expect([consent, policy]).toEqual([undefined, undefined]);
  });
});
