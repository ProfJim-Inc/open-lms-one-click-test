import { schema, type Database } from '@open-lms/db';
import { and, asc, eq, ne } from 'drizzle-orm';
import { type LevelRow, type NamedRef, type TargetRow } from './profile-builder.js';

const { jobRoles, learnerProfiles, learnerSkillLevels, orgUnitMembers, orgUnits } = schema;
const { roleSkillTargets, skills, users } = schema;

export interface MemberRow {
  updatedAt: Date;
}

export interface ProfileRow {
  jobRole?: NamedRef;
  updatedAt: Date;
}

export interface DatedLevelRow extends LevelRow {
  updatedAt: Date;
}

export interface DatedTargetRow extends TargetRow {
  updatedAt: Date;
}

/** The user, if they belong to the organisation and are not deactivated. */
export async function findMember(
  db: Database,
  organisationId: string,
  userId: string,
): Promise<MemberRow | undefined> {
  const [row] = await db
    .select({ updatedAt: users.updatedAt })
    .from(users)
    .where(
      and(
        eq(users.id, userId),
        eq(users.organisationId, organisationId),
        ne(users.status, 'deactivated'),
      ),
    );
  return row;
}

export async function findProfileRow(
  db: Database,
  organisationId: string,
  userId: string,
): Promise<ProfileRow | undefined> {
  const [row] = await db
    .select({
      updatedAt: learnerProfiles.updatedAt,
      jobRoleId: jobRoles.id,
      jobRoleName: jobRoles.name,
    })
    .from(learnerProfiles)
    .leftJoin(jobRoles, eq(jobRoles.id, learnerProfiles.jobRoleId))
    .where(
      and(eq(learnerProfiles.userId, userId), eq(learnerProfiles.organisationId, organisationId)),
    );
  if (!row) {
    return undefined;
  }
  const jobRole =
    row.jobRoleId && row.jobRoleName ? { id: row.jobRoleId, name: row.jobRoleName } : undefined;
  return { updatedAt: row.updatedAt, jobRole };
}

export function findTeams(
  db: Database,
  organisationId: string,
  userId: string,
): Promise<NamedRef[]> {
  // A person can be in a team from two sources, by hand and from a sync; the team is one.
  return db
    .selectDistinct({ id: orgUnits.id, name: orgUnits.name })
    .from(orgUnitMembers)
    .innerJoin(orgUnits, eq(orgUnits.id, orgUnitMembers.orgUnitId))
    .where(
      and(
        eq(orgUnitMembers.userId, userId),
        eq(orgUnitMembers.organisationId, organisationId),
        eq(orgUnits.kind, 'team'),
      ),
    )
    .orderBy(asc(orgUnits.name), asc(orgUnits.id));
}

export function findLevels(
  db: Database,
  organisationId: string,
  userId: string,
): Promise<DatedLevelRow[]> {
  return db
    .select({
      skillId: skills.id,
      name: skills.name,
      level: learnerSkillLevels.level,
      updatedAt: learnerSkillLevels.updatedAt,
    })
    .from(learnerSkillLevels)
    .innerJoin(skills, eq(skills.id, learnerSkillLevels.skillId))
    .where(
      and(
        eq(learnerSkillLevels.userId, userId),
        eq(learnerSkillLevels.organisationId, organisationId),
      ),
    );
}

export function findTargets(
  db: Database,
  organisationId: string,
  jobRoleId: string,
): Promise<DatedTargetRow[]> {
  return db
    .select({
      skillId: skills.id,
      name: skills.name,
      targetLevel: roleSkillTargets.targetLevel,
      updatedAt: roleSkillTargets.updatedAt,
    })
    .from(roleSkillTargets)
    .innerJoin(skills, eq(skills.id, roleSkillTargets.skillId))
    .where(
      and(
        eq(roleSkillTargets.jobRoleId, jobRoleId),
        eq(roleSkillTargets.organisationId, organisationId),
      ),
    );
}
