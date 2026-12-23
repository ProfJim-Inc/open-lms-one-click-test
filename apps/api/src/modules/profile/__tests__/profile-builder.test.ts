import { describe, expect, it } from 'vitest';
import { buildLearnerProfile, type ProfileParts } from '../profile-builder.js';

const USER = '00000000-0000-4000-8000-000000000001';
const ROLE = { id: '00000000-0000-4000-8000-000000000002', name: 'Account Executive' };
const TEAM = { id: '00000000-0000-4000-8000-000000000003', name: 'EMEA Sales' };
const UPDATED_AT = new Date('2026-12-01T09:30:00.000Z');

const SKILL = {
  alpha: '00000000-0000-4000-8000-00000000000a',
  bravo: '00000000-0000-4000-8000-00000000000b',
  charlie: '00000000-0000-4000-8000-00000000000c',
  delta: '00000000-0000-4000-8000-00000000000d',
} as const;
type SkillKey = keyof typeof SKILL;

const level = (key: SkillKey, value: number) => ({ skillId: SKILL[key], name: key, level: value });
const target = (key: SkillKey, value: number) => ({
  skillId: SKILL[key],
  name: key,
  targetLevel: value,
});

function parts(overrides: Partial<ProfileParts> = {}): ProfileParts {
  return {
    userId: USER,
    jobRole: ROLE,
    teams: [TEAM],
    levels: [],
    targets: [],
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

describe('buildLearnerProfile: one skill', () => {
  it.each([
    {
      case: 'level and target: gap is target minus level',
      levels: [level('alpha', 2)],
      targets: [target('alpha', 4)],
      standing: { skillId: SKILL.alpha, name: 'alpha', level: 2, target: 4, gap: 2 },
    },
    {
      case: 'level above target: negative gap',
      levels: [level('alpha', 5)],
      targets: [target('alpha', 3)],
      standing: { skillId: SKILL.alpha, name: 'alpha', level: 5, target: 3, gap: -2 },
    },
    {
      case: 'target only: unassessed, no gap',
      levels: [],
      targets: [target('alpha', 3)],
      standing: { skillId: SKILL.alpha, name: 'alpha', target: 3 },
    },
    {
      case: 'level only: not targeted, no gap',
      levels: [level('alpha', 4)],
      targets: [],
      standing: { skillId: SKILL.alpha, name: 'alpha', level: 4 },
    },
  ])('$case', ({ levels, targets, standing }) => {
    const profile = buildLearnerProfile(parts({ levels, targets }));
    expect(profile.skills).toEqual([standing]);
    expect(profile.skills[0]).toStrictEqual(standing);
  });
});

describe('buildLearnerProfile: whole profile', () => {
  it('carries the user, job role, teams and timestamp through', () => {
    const profile = buildLearnerProfile(parts());
    expect(profile).toEqual({
      userId: USER,
      jobRole: ROLE,
      teams: [TEAM],
      skills: [],
      weaknesses: [],
      updatedAt: '2026-12-01T09:30:00.000Z',
    });
  });

  it('leaves the job role out when the learner has none', () => {
    const profile = buildLearnerProfile(parts({ jobRole: undefined, levels: [level('alpha', 2)] }));
    expect(profile).not.toHaveProperty('jobRole');
    expect(profile.skills).toEqual([{ skillId: SKILL.alpha, name: 'alpha', level: 2 }]);
  });

  it('lists skills by name', () => {
    const profile = buildLearnerProfile(
      parts({ levels: [level('charlie', 1), level('alpha', 1)], targets: [target('bravo', 2)] }),
    );
    expect(profile.skills.map((s) => s.name)).toEqual(['alpha', 'bravo', 'charlie']);
  });

  it('never sets a gap when one side is missing', () => {
    const profile = buildLearnerProfile(
      parts({
        levels: [level('alpha', 1), level('bravo', 3)],
        targets: [target('bravo', 5), target('charlie', 5)],
      }),
    );
    const gaps = Object.fromEntries(profile.skills.map((s) => [s.name, s.gap]));
    expect(gaps).toEqual({ alpha: undefined, bravo: 2, charlie: undefined });
  });
});

describe('buildLearnerProfile: weaknesses', () => {
  it.each([
    {
      case: 'no skills at all',
      levels: [],
      targets: [],
      weaknesses: [],
    },
    {
      case: 'worst gap first',
      levels: [level('alpha', 3), level('bravo', 1), level('charlie', 2)],
      targets: [target('alpha', 4), target('bravo', 5), target('charlie', 4)],
      weaknesses: [SKILL.bravo, SKILL.charlie, SKILL.alpha],
    },
    {
      case: 'equal gaps by name',
      levels: [level('delta', 1), level('bravo', 1)],
      targets: [target('delta', 3), target('bravo', 3)],
      weaknesses: [SKILL.bravo, SKILL.delta],
    },
    {
      case: 'met, exceeded, unassessed and untargeted skills are not weaknesses',
      levels: [level('alpha', 3), level('bravo', 5), level('delta', 1)],
      targets: [target('alpha', 3), target('bravo', 4), target('charlie', 5)],
      weaknesses: [],
    },
  ])('$case', ({ levels, targets, weaknesses }) => {
    expect(buildLearnerProfile(parts({ levels, targets })).weaknesses).toEqual(weaknesses);
  });
});

describe('buildLearnerProfile: contract', () => {
  it('rejects input the contract refuses', () => {
    expect(() => buildLearnerProfile(parts({ levels: [level('alpha', 6)] }))).toThrow();
  });
});
