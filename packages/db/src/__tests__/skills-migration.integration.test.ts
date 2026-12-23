import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders, seedLegacyPerson } from './migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  seedOrganisation,
  seedUnit,
  sqlStateOf,
  type OpenTestDb,
  type TestDb,
} from './test-db.js';
import * as schema from '../schema.js';

const LAST_BEFORE_SKILLS = '0003_mixed_mockingbird';
const NEW_TABLES = [
  'job_roles',
  'learner_profiles',
  'learner_skill_levels',
  'role_skill_targets',
  'skills',
];

const upgrade = (db: TestDb) => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

async function existingRows(db: TestDb) {
  const counts = await db.execute(sql`
    select (select count(*) from organisations) as organisations,
           (select count(*) from users) as users,
           (select count(*) from org_units) as org_units,
           (select count(*) from org_unit_members) as org_unit_members,
           (select count(*) from role_assignments) as role_assignments`);
  return counts.rows[0];
}

async function seedTeamWithMember(db: TestDb) {
  const org = await seedOrganisation(db);
  const person = await seedLegacyPerson(db, org);
  const team = await seedUnit(db, org);
  await db
    .insert(schema.orgUnitMembers)
    .values({ organisationId: org, orgUnitId: team, userId: person });
  await db
    .insert(schema.roleAssignments)
    .values({ organisationId: org, userId: person, role: 'manager', orgUnitId: team });
  return { org, person };
}

let t: OpenTestDb;

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE_SKILLS));
});

afterEach(async () => {
  await t.close();
});

afterAll(() => {
  removeMigrationFolders();
});

describe('upgrading a database that already has people, teams and roles', () => {
  it('adds the five tables empty and leaves every existing row alone', async () => {
    await seedTeamWithMember(t.db);
    const before = await existingRows(t.db);

    await upgrade(t.db);

    expect(await existingRows(t.db)).toEqual(before);
    const tables = await t.db.execute(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_name in ${NEW_TABLES} order by table_name`);
    expect(tables.rows.map((row) => (row as { table_name: string }).table_name)).toEqual(
      NEW_TABLES,
    );
  });

  it('lets an existing person get a profile and a skill level', async () => {
    const { org, person } = await seedTeamWithMember(t.db);

    await upgrade(t.db);

    const [skill] = await t.db
      .insert(schema.skills)
      .values({ organisationId: org, name: 'Discovery' })
      .returning();
    await t.db.insert(schema.learnerProfiles).values({ userId: person, organisationId: org });
    const state = await sqlStateOf(
      t.db.insert(schema.learnerSkillLevels).values({
        organisationId: org,
        userId: person,
        skillId: skill.id,
        level: 2,
        source: 'assessment',
      }),
    );
    expect(state).toBeUndefined();
  });
});
