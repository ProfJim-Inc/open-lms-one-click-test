import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openTestDb,
  seedJobRole,
  seedOrganisation,
  seedPerson,
  seedSkill,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from './test-db.js';
import * as schema from '../schema.js';

type NewProfile = typeof schema.learnerProfiles.$inferInsert;
type NewLevel = typeof schema.learnerSkillLevels.$inferInsert;

let t: OpenTestDb;
let orgA: string;
let orgB: string;

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const addProfile = (values: NewProfile) => t.db.insert(schema.learnerProfiles).values(values);
const addLevel = (values: NewLevel) => t.db.insert(schema.learnerSkillLevels).values(values);

const profileOf = (userId: string) =>
  t.db.select().from(schema.learnerProfiles).where(eq(schema.learnerProfiles.userId, userId));

const levelsOf = (userId: string) =>
  t.db.select().from(schema.learnerSkillLevels).where(eq(schema.learnerSkillLevels.userId, userId));

async function learnerWithSkill(organisationId = orgA) {
  return { userId: await seedPerson(t.db, organisationId), skillId: await seedSkill(t.db, orgA) };
}

describe('a learner profile', () => {
  it('accepts a learner with or without a job role', async () => {
    const jobRoleId = await seedJobRole(t.db, orgA);
    for (const job of [{ jobRoleId }, {}]) {
      const userId = await seedPerson(t.db, orgA);
      expect(
        await sqlStateOf(addProfile({ userId, organisationId: orgA, ...job })),
      ).toBeUndefined();
    }
  });

  it('is one per learner', async () => {
    const userId = await seedPerson(t.db, orgA);
    await addProfile({ userId, organisationId: orgA });
    expect(await sqlStateOf(addProfile({ userId, organisationId: orgA }))).toBe(SQLSTATE.unique);
  });

  it.each([
    ['learner', () => seedPerson(t.db, orgB), () => seedJobRole(t.db, orgA)],
    ['job role', () => seedPerson(t.db, orgA), () => seedJobRole(t.db, orgB)],
  ])('rejects a %s from another organisation', async (_, person, jobRole) => {
    const [userId, jobRoleId] = [await person(), await jobRole()];
    const state = await sqlStateOf(addProfile({ userId, organisationId: orgA, jobRoleId }));
    expect(state).toBe(SQLSTATE.foreignKey);
  });
});

describe('a learner skill level', () => {
  it.each([1, 5])('accepts level %i', async (level) => {
    const { userId, skillId } = await learnerWithSkill();
    const state = await sqlStateOf(
      addLevel({ organisationId: orgA, userId, skillId, level, source: 'assessment' }),
    );
    expect(state).toBeUndefined();
  });

  it.each([0, 6])('rejects level %i', async (level) => {
    const { userId, skillId } = await learnerWithSkill();
    const state = await sqlStateOf(
      addLevel({ organisationId: orgA, userId, skillId, level, source: 'coach' }),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it.each(['assessment', 'coach', 'roleplay', 'manual'] as const)(
    'accepts source %s',
    async (source) => {
      const { userId, skillId } = await learnerWithSkill();
      const state = await sqlStateOf(
        addLevel({ organisationId: orgA, userId, skillId, level: 3, source }),
      );
      expect(state).toBeUndefined();
    },
  );

  it('rejects an unknown source', async () => {
    const { userId, skillId } = await learnerWithSkill();
    const source = 'guess' as NewLevel['source'];
    const state = await sqlStateOf(
      addLevel({ organisationId: orgA, userId, skillId, level: 3, source }),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it('is one per learner per skill', async () => {
    const { userId, skillId } = await learnerWithSkill();
    await addLevel({ organisationId: orgA, userId, skillId, level: 2, source: 'manual' });
    const state = await sqlStateOf(
      addLevel({ organisationId: orgA, userId, skillId, level: 3, source: 'coach' }),
    );
    expect(state).toBe(SQLSTATE.unique);
  });

  it.each([
    ['learner', () => seedPerson(t.db, orgB), () => seedSkill(t.db, orgA)],
    ['skill', () => seedPerson(t.db, orgA), () => seedSkill(t.db, orgB)],
  ])('rejects a %s from another organisation', async (_, person, skill) => {
    const [userId, skillId] = [await person(), await skill()];
    const state = await sqlStateOf(
      addLevel({ organisationId: orgA, userId, skillId, level: 3, source: 'roleplay' }),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });
});

describe('deleting', () => {
  it('a learner removes their profile and levels', async () => {
    const { userId, skillId } = await learnerWithSkill();
    await addProfile({ userId, organisationId: orgA });
    await addLevel({ organisationId: orgA, userId, skillId, level: 3, source: 'manual' });
    await t.db.delete(schema.users).where(eq(schema.users.id, userId));
    expect([await profileOf(userId), await levelsOf(userId)]).toEqual([[], []]);
  });

  it('a skill removes its levels and keeps the profile', async () => {
    const { userId, skillId } = await learnerWithSkill();
    await addProfile({ userId, organisationId: orgA });
    await addLevel({ organisationId: orgA, userId, skillId, level: 3, source: 'manual' });
    await t.db.delete(schema.skills).where(eq(schema.skills.id, skillId));
    expect(await levelsOf(userId)).toEqual([]);
    expect(await profileOf(userId)).toHaveLength(1);
  });

  it('a job role a learner holds is refused', async () => {
    const [userId, jobRoleId] = [await seedPerson(t.db, orgA), await seedJobRole(t.db, orgA)];
    await addProfile({ userId, organisationId: orgA, jobRoleId });
    const state = await sqlStateOf(
      t.db.delete(schema.jobRoles).where(eq(schema.jobRoles.id, jobRoleId)),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });

  it('an organisation removes its whole skills map and every profile', async () => {
    const org = await seedOrganisation(t.db);
    const [userId, skillId] = [await seedPerson(t.db, org), await seedSkill(t.db, org)];
    const jobRoleId = await seedJobRole(t.db, org);
    await t.db
      .insert(schema.roleSkillTargets)
      .values({ organisationId: org, jobRoleId, skillId, targetLevel: 4 });
    await addProfile({ userId, organisationId: org, jobRoleId });
    await addLevel({ organisationId: org, userId, skillId, level: 2, source: 'manual' });

    await t.db.delete(schema.organisations).where(eq(schema.organisations.id, org));

    const left = await t.db.execute(sql`
      select (select count(*) from skills where organisation_id = ${org})
           + (select count(*) from job_roles where organisation_id = ${org})
           + (select count(*) from role_skill_targets where organisation_id = ${org})
           + (select count(*) from learner_profiles where organisation_id = ${org})
           + (select count(*) from learner_skill_levels where organisation_id = ${org}) as rows`);
    expect(Number((left.rows[0] as { rows: unknown }).rows)).toBe(0);
  });
});
