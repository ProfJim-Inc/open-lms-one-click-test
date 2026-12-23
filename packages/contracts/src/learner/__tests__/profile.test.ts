import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_EXECUTIVE,
  DISCOVERY,
  ENTERPRISE_TEAM,
  ISSUED_AT,
  NEGOTIATION,
  USER_ID,
  WEST_TEAM,
} from '../__fixtures__/ids.js';
import { LearnerProfile } from '../profile.js';

const negotiation = { skillId: NEGOTIATION, name: 'Negotiation', level: 2, target: 4, gap: 2 };
const west = { id: WEST_TEAM, name: 'West' };
const enterprise = { id: ENTERPRISE_TEAM, name: 'Enterprise' };
const discovery = { skillId: DISCOVERY, name: 'Discovery', level: 4, target: 3, gap: -1 };

function profile(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    userId: USER_ID,
    jobRole: { id: ACCOUNT_EXECUTIVE, name: 'Account Executive' },
    teams: [west],
    skills: [negotiation, discovery],
    weaknesses: [NEGOTIATION],
    updatedAt: ISSUED_AT,
    ...overrides,
  };
}

describe('LearnerProfile', () => {
  it('accepts one learner with levels, targets, gaps and weaknesses', () => {
    expect(LearnerProfile.safeParse(profile()).success).toBe(true);
  });
  it('accepts a learner with no job role yet, such as one just invited', () => {
    expect(LearnerProfile.safeParse(profile({ jobRole: undefined })).success).toBe(true);
  });
  it('rejects a job role with no name', () => {
    const jobRole = { id: ACCOUNT_EXECUTIVE, name: ' ' };
    expect(LearnerProfile.safeParse(profile({ jobRole })).success).toBe(false);
  });
  it('accepts a learner in several teams, as org units allow', () => {
    expect(LearnerProfile.safeParse(profile({ teams: [west, enterprise] })).success).toBe(true);
  });
  it('accepts a learner in no team', () => {
    expect(LearnerProfile.safeParse(profile({ teams: [] })).success).toBe(true);
  });
  it('rejects the same team listed twice', () => {
    expect(LearnerProfile.safeParse(profile({ teams: [west, west] })).success).toBe(false);
  });
  it('rejects a gap that is not target minus level', () => {
    const wrong = { ...negotiation, gap: 1 };
    expect(LearnerProfile.safeParse(profile({ skills: [wrong] })).success).toBe(false);
  });
  it('accepts a skill the job role targets but the learner was never assessed in', () => {
    const unassessed = { skillId: NEGOTIATION, name: 'Negotiation', target: 4 };
    const parsed = profile({ skills: [unassessed], weaknesses: [] });
    expect(LearnerProfile.safeParse(parsed).success).toBe(true);
  });
  it('accepts a level in a skill no target covers, such as for a learner with no job role', () => {
    const untargeted = { skillId: DISCOVERY, name: 'Discovery', level: 3 };
    const parsed = profile({ jobRole: undefined, skills: [untargeted], weaknesses: [] });
    expect(LearnerProfile.safeParse(parsed).success).toBe(true);
  });
  it.each([
    ['no level', { skillId: NEGOTIATION, name: 'Negotiation', target: 4, gap: 4 }],
    ['no target', { skillId: NEGOTIATION, name: 'Negotiation', level: 2, gap: -2 }],
  ])('rejects a gap with %s to measure it from', (_, skill) => {
    expect(LearnerProfile.safeParse(profile({ skills: [skill], weaknesses: [] })).success).toBe(
      false,
    );
  });
  it('rejects a missing gap when both level and target are known', () => {
    const noGap = { skillId: NEGOTIATION, name: 'Negotiation', level: 2, target: 4 };
    expect(LearnerProfile.safeParse(profile({ skills: [noGap] })).success).toBe(false);
  });
  it('rejects a skill with neither a level nor a target', () => {
    const empty = { skillId: NEGOTIATION, name: 'Negotiation' };
    expect(LearnerProfile.safeParse(profile({ skills: [empty], weaknesses: [] })).success).toBe(
      false,
    );
  });
  it('rejects an unassessed skill as a weakness, since it has no gap yet', () => {
    const unassessed = { skillId: NEGOTIATION, name: 'Negotiation', target: 4 };
    const parsed = profile({ skills: [unassessed], weaknesses: [NEGOTIATION] });
    expect(LearnerProfile.safeParse(parsed).success).toBe(false);
  });
  it('rejects a weakness the learner has no gap in', () => {
    expect(LearnerProfile.safeParse(profile({ weaknesses: [DISCOVERY] })).success).toBe(false);
  });
  it('rejects a skill listed twice', () => {
    const twice = profile({ skills: [negotiation, negotiation] });
    expect(LearnerProfile.safeParse(twice).success).toBe(false);
  });
});
