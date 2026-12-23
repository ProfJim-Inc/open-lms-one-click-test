import { describe, expect, it } from 'vitest';
import { ACCOUNT_EXECUTIVE, NEGOTIATION } from '../__fixtures__/ids.js';
import { RoleSkillTarget, Skill, SkillLevel } from '../skills.js';

describe('SkillLevel', () => {
  it.each([1, 3, 5])('accepts %i', (level) => {
    expect(SkillLevel.safeParse(level).success).toBe(true);
  });
  it.each([0, 6, 2.5])('rejects %s', (level) => {
    expect(SkillLevel.safeParse(level).success).toBe(false);
  });
});

describe('Skill', () => {
  it('accepts a named skill', () => {
    expect(Skill.safeParse({ id: NEGOTIATION, name: 'Negotiation' }).success).toBe(true);
  });
  it('rejects a blank name', () => {
    expect(Skill.safeParse({ id: NEGOTIATION, name: '  ' }).success).toBe(false);
  });
});

describe('RoleSkillTarget', () => {
  it('accepts a target for a job role, by id', () => {
    const target = { jobRoleId: ACCOUNT_EXECUTIVE, skillId: NEGOTIATION, targetLevel: 4 };
    expect(RoleSkillTarget.safeParse(target).success).toBe(true);
  });
  it('rejects a target outside 1–5', () => {
    const target = { jobRoleId: ACCOUNT_EXECUTIVE, skillId: NEGOTIATION, targetLevel: 7 };
    expect(RoleSkillTarget.safeParse(target).success).toBe(false);
  });
  it('rejects a role given by name, so a rename never orphans its targets', () => {
    const target = { role: 'Account Executive', skillId: NEGOTIATION, targetLevel: 4 };
    expect(RoleSkillTarget.safeParse(target).success).toBe(false);
  });
});
