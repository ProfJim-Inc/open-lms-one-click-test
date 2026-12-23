// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { memberChangeDone, memberResultCopy, removeText } from '../members';

describe('what removing a person from a unit is said to do', () => {
  it('says they leave this unit only and may be left in none, as the API does it', () => {
    expect(removeText([])).toBe(
      'They leave this unit only and are not moved to another: if it is the only unit they are in, they will be in none until someone adds them to one. Courses they have only through this unit are taken away, and their progress is kept.',
    );
  });

  it('says so when a sync also keeps them here, so they will still be listed', () => {
    expect(removeText(['scim'])).toContain(
      'Your identity provider also keeps them in this unit, so they stay in it until that changes there.',
    );
  });
});

describe('what is said once a change of who is in a unit has an answer', () => {
  it('names the person who was added', () => {
    expect(memberResultCopy({ kind: 'added', unit: null }, 'Ada')).toBe('Ada is now in this unit.');
  });

  it('names the person who was removed', () => {
    expect(memberResultCopy({ kind: 'removed', still: [], unit: null }, 'Ada')).toBe(
      'Ada was removed from this unit.',
    );
  });

  it('says what still keeps a removed person in the unit', () => {
    expect(memberResultCopy({ kind: 'removed', still: ['ldap'], unit: null }, 'Ada')).toBe(
      'Ada is no longer placed here by hand, but your directory (LDAP) still keeps them in this unit.',
    );
  });

  it('does not guess which of the two reasons stopped an add', () => {
    expect(memberResultCopy({ kind: 'not_placed' }, 'Ada')).toBe(
      'Ada was not added. They may be deactivated, or someone else may be changing this unit right now. Try again.',
    );
  });

  it('uses the tree’s own words where the reason is the same', () => {
    expect(memberResultCopy({ kind: 'refused' }, 'Ada')).toContain('no longer have permission');
    expect(memberResultCopy({ kind: 'failed', requestId: 'req-7' }, 'Ada')).toContain('req-7');
    expect(memberResultCopy({ kind: 'not_sent' }, 'Ada')).toContain('could not be sent');
  });

  it('counts only a change that was made as done', () => {
    expect(memberChangeDone({ kind: 'added', unit: null })).toBe(true);
    expect(memberChangeDone({ kind: 'removed', still: ['scim'], unit: null })).toBe(true);
    expect(memberChangeDone({ kind: 'busy' })).toBe(false);
  });
});
