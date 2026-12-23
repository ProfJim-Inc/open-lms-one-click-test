import { describe, expect, it } from 'vitest';
import { CHANGE, changeLabel, givenText, REMOVE, removeLabel } from '../mappings';

describe('what a mapping gives', () => {
  it('is the role by the name the admin area uses', () => {
    expect(givenText('admin', false, null)).toBe('Admin');
    expect(givenText('author', false, null)).toBe('Creator');
  });

  it('names the team a role is held over, or says it is one team when the name is not known', () => {
    expect(givenText('manager', true, 'Sales')).toBe('Manager over Sales');
    expect(givenText('manager', true, null)).toBe('Manager over one team');
  });
});

describe("what a row's buttons are called", () => {
  // Speech input finds a button by the words on it (WCAG 2.5.3), so the name starts with them.
  it('starts with the words on the button, then names the group', () => {
    expect(changeLabel('/LMS-Admins')).toBe(`${CHANGE.open} for /LMS-Admins`);
    expect(removeLabel('/LMS-Admins').startsWith(REMOVE.open)).toBe(true);
  });
});
