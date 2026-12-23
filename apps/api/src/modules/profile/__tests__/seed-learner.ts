import { schema } from '@open-lms/db';
import { seedJobRole, seedPerson, seedSkill, seedUnit, type TestDb } from '@open-lms/db/testing';

type NewLevel = typeof schema.learnerSkillLevels.$inferInsert;

export async function addMember(
  db: TestDb,
  organisationId: string,
  orgUnitId: string,
  userId: string,
) {
  await db.insert(schema.orgUnitMembers).values({ organisationId, orgUnitId, userId });
}

export async function addLevel(db: TestDb, values: Omit<NewLevel, 'source'>) {
  await db.insert(schema.learnerSkillLevels).values({ source: 'assessment', ...values });
}

export async function addTarget(
  db: TestDb,
  organisationId: string,
  jobRoleId: string,
  skillId: string,
  targetLevel: number,
) {
  await db
    .insert(schema.roleSkillTargets)
    .values({ organisationId, jobRoleId, skillId, targetLevel });
}

export async function addRole(
  db: TestDb,
  organisationId: string,
  userId: string,
  role: string,
  orgUnitId?: string,
) {
  await db.insert(schema.roleAssignments).values({ organisationId, userId, role, orgUnitId });
}

/** The skills a typical Account Executive is levelled or targeted on, and where she stands. */
export const AE_SKILLS = [
  { key: 'negotiation', name: 'Negotiation', level: 2, target: 4 },
  { key: 'discovery', name: 'Discovery', level: 4, target: 3 },
  { key: 'objections', name: 'Objection handling', target: 3 },
  { key: 'forecasting', name: 'Forecasting', level: 3 },
] as const;
type SkillKey = (typeof AE_SKILLS)[number]['key'];

export interface SeededLearner {
  userId: string;
  jobRole: { id: string; name: string };
  teams: { id: string; name: string }[];
  divisionId: string;
  skills: Record<SkillKey, string>;
}

async function seedAeSkills(db: TestDb, organisationId: string, userId: string, jobRoleId: string) {
  const skills = {} as Record<SkillKey, string>;
  for (const skill of AE_SKILLS) {
    const skillId = await seedSkill(db, organisationId, skill.name);
    skills[skill.key] = skillId;
    if ('level' in skill) {
      await addLevel(db, { organisationId, userId, skillId, level: skill.level });
    }
    if ('target' in skill) {
      await addTarget(db, organisationId, jobRoleId, skillId, skill.target);
    }
  }
  return skills;
}

/**
 * An Account Executive in two teams and one division, with a profile row. Call once per
 * organisation: skill and job role names are unique within one.
 */
export async function seedAccountExecutive(
  db: TestDb,
  organisationId: string,
): Promise<SeededLearner> {
  const userId = await seedPerson(db, organisationId, { status: 'active' });
  const jobRole = {
    id: await seedJobRole(db, organisationId, 'Account Executive'),
    name: 'Account Executive',
  };
  await db.insert(schema.learnerProfiles).values({ userId, organisationId, jobRoleId: jobRole.id });

  const teams = [];
  for (const name of ['EMEA Sales', 'Enterprise Pod']) {
    const id = await seedUnit(db, organisationId, { name, kind: 'team' });
    await addMember(db, organisationId, id, userId);
    teams.push({ id, name });
  }
  const divisionId = await seedUnit(db, organisationId, { name: 'Sales', kind: 'division' });
  await addMember(db, organisationId, divisionId, userId);

  const skills = await seedAeSkills(db, organisationId, userId, jobRole.id);
  return { userId, jobRole, teams, divisionId, skills };
}
