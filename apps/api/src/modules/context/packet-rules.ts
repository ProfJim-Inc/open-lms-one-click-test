import {
  type ContextField,
  type ContextPacket,
  type ContextRecord,
  type ContextSource,
  type LearnerProfile,
} from '@open-lms/contracts';

type Learner = ContextPacket['learner'];
type WeakSkill = ContextPacket['weakSkills'][number];

export type RecordField = 'accounts' | 'deals' | 'docs' | 'tickets';
export type ContextRecords = Partial<Record<RecordField, ContextRecord[]>>;

interface LearnerRule {
  field: ContextField;
  pick: (profile: LearnerProfile) => Learner;
}

interface RecordRule {
  field: RecordField;
  consent: ContextSource;
}

// The LMS already holds these, so the admin's policy is enough; names only, never ids.
export const LEARNER_RULES: readonly LearnerRule[] = [
  { field: 'role', pick: (p) => (p.jobRole ? { role: p.jobRole.name } : {}) },
  {
    field: 'team',
    pick: (p) => (p.teams.length > 0 ? { teams: p.teams.map((team) => team.name) } : {}),
  },
];

// These come from outside systems, so each also needs the learner's yes for its source.
export const RECORD_RULES: readonly RecordRule[] = [
  { field: 'accounts', consent: 'crm' },
  { field: 'deals', consent: 'crm' },
  { field: 'docs', consent: 'docs' },
  { field: 'tickets', consent: 'tickets' },
];

type SkillStanding = LearnerProfile['skills'][number];
type Assessed = SkillStanding & { level: number; target: number; gap: number };

const isWeak = (skill: SkillStanding | undefined): skill is Assessed =>
  skill?.level !== undefined && skill.target !== undefined && (skill.gap ?? 0) > 0;

/** Skills with a gap, in the profile's worst-first order. */
export function weakSkillsOf(profile: LearnerProfile): WeakSkill[] {
  const byId = new Map(profile.skills.map((skill) => [skill.skillId, skill]));
  return profile.weaknesses
    .map((skillId) => byId.get(skillId))
    .filter(isWeak)
    .map(({ skillId, name, level, target }) => ({ skillId, name, level, target }));
}
