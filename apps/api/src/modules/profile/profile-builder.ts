import { LearnerProfile, type SkillStanding } from '@open-lms/contracts';

export interface NamedRef {
  id: string;
  name: string;
}

export interface LevelRow {
  skillId: string;
  name: string;
  level: number;
}

export interface TargetRow {
  skillId: string;
  name: string;
  targetLevel: number;
}

/** Everything a profile is built from, already scoped to one learner in one organisation. */
export interface ProfileParts {
  userId: string;
  jobRole?: NamedRef;
  teams: NamedRef[];
  levels: LevelRow[];
  /** The learner's job role targets; empty when they have no job role. */
  targets: TargetRow[];
  updatedAt: Date;
}

const byNameThenId = (a: SkillStanding, b: SkillStanding): number =>
  a.name.localeCompare(b.name) || a.skillId.localeCompare(b.skillId);

function withGap(standing: SkillStanding): SkillStanding {
  const { level, target } = standing;
  return level === undefined || target === undefined
    ? standing
    : { ...standing, gap: target - level };
}

function mergeStandings(levels: LevelRow[], targets: TargetRow[]): SkillStanding[] {
  const bySkill = new Map<string, SkillStanding>();
  for (const { skillId, name, level } of levels) {
    bySkill.set(skillId, { skillId, name, level });
  }
  for (const { skillId, name, targetLevel } of targets) {
    bySkill.set(skillId, { skillId, name, ...bySkill.get(skillId), target: targetLevel });
  }
  return [...bySkill.values()].map(withGap).sort(byNameThenId);
}

// Worst first; ties fall back to name so the order is stable between reads.
function weaknessesOf(skills: SkillStanding[]): string[] {
  return skills
    .filter((s) => (s.gap ?? 0) > 0)
    .sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0) || byNameThenId(a, b))
    .map((s) => s.skillId);
}

export function buildLearnerProfile(parts: ProfileParts): LearnerProfile {
  const skills = mergeStandings(parts.levels, parts.targets);
  return LearnerProfile.parse({
    userId: parts.userId,
    ...(parts.jobRole ? { jobRole: parts.jobRole } : {}),
    teams: parts.teams,
    skills,
    weaknesses: weaknessesOf(skills),
    updatedAt: parts.updatedAt.toISOString(),
  });
}
