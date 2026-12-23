import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openTestDb,
  seedJobRole,
  seedOrganisation,
  seedSkill,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from './test-db.js';
import * as schema from '../schema.js';

type NewTarget = typeof schema.roleSkillTargets.$inferInsert;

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

const addSkill = (organisationId: string, name: string) =>
  t.db.insert(schema.skills).values({ organisationId, name });

const addJobRole = (organisationId: string, name: string) =>
  t.db.insert(schema.jobRoles).values({ organisationId, name });

const setTarget = (values: NewTarget) => t.db.insert(schema.roleSkillTargets).values(values);

const targetsOf = (jobRoleId: string) =>
  t.db
    .select()
    .from(schema.roleSkillTargets)
    .where(eq(schema.roleSkillTargets.jobRoleId, jobRoleId));

describe.each([
  { table: 'skills', add: addSkill },
  { table: 'job_roles', add: addJobRole },
])('a name in $table', ({ add }) => {
  it('is accepted once per organisation', async () => {
    expect(await sqlStateOf(add(orgA, `Discovery ${crypto.randomUUID()}`))).toBeUndefined();
  });

  it.each([
    ['the same letter case', (name: string) => name],
    ['a different letter case', (name: string) => name.toUpperCase()],
  ])('cannot repeat in one organisation with %s', async (_, variant) => {
    const name = `Negotiation ${crypto.randomUUID()}`;
    await add(orgA, name);
    expect(await sqlStateOf(add(orgA, variant(name)))).toBe(SQLSTATE.unique);
  });

  it('can repeat across organisations', async () => {
    const name = `Closing ${crypto.randomUUID()}`;
    await add(orgA, name);
    expect(await sqlStateOf(add(orgB, name))).toBeUndefined();
  });
});

describe('a skill', () => {
  it('has an optional description and both timestamps', async () => {
    const id = await seedSkill(t.db, orgA);
    const [skill] = await t.db.select().from(schema.skills).where(eq(schema.skills.id, id));
    expect(skill).toMatchObject({ description: null, organisationId: orgA });
    expect(skill.createdAt).toBeInstanceOf(Date);
    expect(skill.updatedAt).toBeInstanceOf(Date);
  });
});

describe('a job role source id', () => {
  const synced = (organisationId: string, source: string, sourceId: string) =>
    t.db
      .insert(schema.jobRoles)
      .values({ organisationId, name: `synced ${crypto.randomUUID()}`, source, sourceId });

  it('cannot repeat for one source in one organisation', async () => {
    await synced(orgA, 'hr', 'title-1');
    expect(await sqlStateOf(synced(orgA, 'hr', 'title-1'))).toBe(SQLSTATE.unique);
  });

  it('can repeat for another source or another organisation', async () => {
    await synced(orgA, 'hr', 'title-2');
    expect(await sqlStateOf(synced(orgA, 'scim', 'title-2'))).toBeUndefined();
    expect(await sqlStateOf(synced(orgB, 'hr', 'title-2'))).toBeUndefined();
  });

  it('is empty on job roles made by hand, and many can be', async () => {
    const first = await seedJobRole(t.db, orgA);
    const state = await sqlStateOf(addJobRole(orgA, `by hand ${crypto.randomUUID()}`));
    const rows = await t.db.select().from(schema.jobRoles).where(eq(schema.jobRoles.id, first));
    expect(rows).toMatchObject([{ source: 'manual', sourceId: null }]);
    expect(state).toBeUndefined();
  });
});

describe('a role skill target', () => {
  it('accepts a job role and skill of one organisation at levels 1 to 5', async () => {
    const jobRoleId = await seedJobRole(t.db, orgA);
    for (const targetLevel of [1, 5]) {
      const skillId = await seedSkill(t.db, orgA);
      const values = { organisationId: orgA, jobRoleId, skillId, targetLevel };
      expect(await sqlStateOf(setTarget(values))).toBeUndefined();
    }
  });

  it.each([0, 6])('rejects target level %i', async (targetLevel) => {
    const [jobRoleId, skillId] = [await seedJobRole(t.db, orgA), await seedSkill(t.db, orgA)];
    const state = await sqlStateOf(
      setTarget({ organisationId: orgA, jobRoleId, skillId, targetLevel }),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it('is set once per job role and skill', async () => {
    const [jobRoleId, skillId] = [await seedJobRole(t.db, orgA), await seedSkill(t.db, orgA)];
    await setTarget({ organisationId: orgA, jobRoleId, skillId, targetLevel: 3 });
    const state = await sqlStateOf(
      setTarget({ organisationId: orgA, jobRoleId, skillId, targetLevel: 4 }),
    );
    expect(state).toBe(SQLSTATE.unique);
  });

  it.each([
    ['job role', () => seedJobRole(t.db, orgB), () => seedSkill(t.db, orgA)],
    ['skill', () => seedJobRole(t.db, orgA), () => seedSkill(t.db, orgB)],
  ])('rejects a %s from another organisation', async (_, jobRole, skill) => {
    const [jobRoleId, skillId] = [await jobRole(), await skill()];
    const state = await sqlStateOf(
      setTarget({ organisationId: orgA, jobRoleId, skillId, targetLevel: 3 }),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });
});

describe('deleting', () => {
  it('a skill removes its targets', async () => {
    const [jobRoleId, skillId] = [await seedJobRole(t.db, orgA), await seedSkill(t.db, orgA)];
    await setTarget({ organisationId: orgA, jobRoleId, skillId, targetLevel: 3 });
    await t.db.delete(schema.skills).where(eq(schema.skills.id, skillId));
    expect(await targetsOf(jobRoleId)).toEqual([]);
  });

  it('a job role with a target is refused', async () => {
    const [jobRoleId, skillId] = [await seedJobRole(t.db, orgA), await seedSkill(t.db, orgA)];
    await setTarget({ organisationId: orgA, jobRoleId, skillId, targetLevel: 3 });
    const state = await sqlStateOf(
      t.db.delete(schema.jobRoles).where(eq(schema.jobRoles.id, jobRoleId)),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });

  it('a job role nothing points at is allowed', async () => {
    const jobRoleId = await seedJobRole(t.db, orgA);
    const state = await sqlStateOf(
      t.db.delete(schema.jobRoles).where(eq(schema.jobRoles.id, jobRoleId)),
    );
    expect(state).toBeUndefined();
  });
});
