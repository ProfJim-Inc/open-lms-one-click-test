// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { inUseCopy, refusalCopy, resultCopy } from '../changes';

const NOTHING = {
  units: 0,
  people: 0,
  roles: false,
  rules: false,
  paths: false,
  mappings: false,
  other: false,
};

describe('the words for a change that was not made', () => {
  it('names everything still in a unit that cannot be deleted', () => {
    expect(inUseCopy({ units: 1, people: 1200, roles: true })).toBe(
      'This unit still has 1 unit under it, 1,200 people in it and someone who manages it. Move or remove them first. Managers are removed on the Roles page, under "Managers over a unit".',
    );
  });

  it('says where managers are removed only when a manager is in the way', () => {
    expect(inUseCopy({ units: 0, people: 0, roles: true })).toBe(
      'This unit still has someone who manages it. Move or remove them first. Managers are removed on the Roles page, under "Managers over a unit".',
    );
    expect(inUseCopy({ units: 2, people: 0, roles: false })).not.toContain('Roles page');
  });

  const COURSES = 'Courses are taken from it on each course\'s page, under "Assigned to".';
  const PATHS = 'Learning paths are taken from it on each path\'s page, under "Assigned to".';
  const GROUPS = 'Sign-in groups are removed in the sign-in settings, under "Groups to roles".';

  it.each([
    [{ rules: true }, 'courses assigned to it', COURSES],
    [{ paths: true }, 'learning paths assigned to it', PATHS],
    [{ mappings: true }, 'sign-in groups that give a role over it', GROUPS],
  ])('says what is in the way and where it is removed: %j', (inUse, what, where) => {
    expect(inUseCopy(inUse)).toBe(
      `This unit still has ${what}. Move or remove them first. ${where}`,
    );
  });

  it('names several at once, each with its place', () => {
    expect(inUseCopy({ people: 2, roles: true, rules: true, mappings: true })).toBe(
      `This unit still has 2 people in it, someone who manages it, courses assigned to it and sign-in groups that give a role over it. Move or remove them first. Managers are removed on the Roles page, under "Managers over a unit". ${COURSES} ${GROUPS}`,
    );
  });

  it('is honest about something it does not know, and blames nobody', () => {
    const text = refusalCopy({ reason: 'in_use', inUse: { ...NOTHING, other: true } });
    expect(text).toBe(
      'Something this page cannot name still uses this unit, so it cannot be deleted yet.',
    );
    expect(text).not.toMatch(/someone else/i);
    expect(inUseCopy({ rules: true, other: true })).toBe(
      `This unit still has courses assigned to it. Move or remove them first. ${COURSES} Something else that this page cannot name uses it as well.`,
    );
  });

  it('names one thing alone', () => {
    expect(inUseCopy({ units: 0, people: 1, roles: false })).toBe(
      'This unit still has 1 person in it. Move or remove them first.',
    );
  });

  it('falls back to the general words when the counts have since gone to zero', () => {
    const refusal = { reason: 'in_use', inUse: NOTHING } as const;
    expect(refusalCopy(refusal)).toBe(
      'This unit is still in use. Move or remove what is in it first.',
    );
  });

  it('says the limit when the tree would be too deep, and does not guess otherwise', () => {
    expect(refusalCopy({ reason: 'too_deep' })).toBe(
      'The tree can be at most 16 levels deep, and this would go past that. Choose a place higher up.',
    );
    expect(refusalCopy({ reason: 'conflict' })).not.toMatch(/deep/);
  });

  it('says nothing for a change that was made', () => {
    expect(resultCopy({ kind: 'done', unit: null })).toBeNull();
  });

  it('gives the reference when there is one', () => {
    expect(resultCopy({ kind: 'failed', requestId: 'req-7' })).toContain('req-7');
    expect(resultCopy({ kind: 'failed', requestId: null })).not.toContain('reference');
  });
});
