import { type LearnerProfile } from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { buildLearnerProfile } from './profile-builder.js';
import {
  findLevels,
  findMember,
  findProfileRow,
  findTargets,
  findTeams,
} from './profile.queries.js';

const latestOf = (dates: Date[]): Date => new Date(Math.max(...dates.map((d) => d.getTime())));

/** The learner's profile, or undefined when they are not an active member of the organisation. */
export async function getLearnerProfile(
  db: Database,
  organisationId: string,
  userId: string,
): Promise<LearnerProfile | undefined> {
  const member = await findMember(db, organisationId, userId);
  if (!member) {
    return undefined;
  }
  const [profileRow, teams, levels] = await Promise.all([
    findProfileRow(db, organisationId, userId),
    findTeams(db, organisationId, userId),
    findLevels(db, organisationId, userId),
  ]);
  const jobRole = profileRow?.jobRole;
  const targets = jobRole ? await findTargets(db, organisationId, jobRole.id) : [];
  const dated = [member, ...(profileRow ? [profileRow] : []), ...levels, ...targets];
  return buildLearnerProfile({
    userId,
    jobRole,
    teams,
    levels,
    targets,
    updatedAt: latestOf(dated.map((row) => row.updatedAt)),
  });
}
