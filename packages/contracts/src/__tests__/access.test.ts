import { describe, expect, it } from 'vitest';
import { needsCode, PERMISSIONS, permissionsOf, ROLE_PERMISSIONS, ROLES } from '../access.js';

describe('permissionsOf', () => {
  it('gives nothing to someone with no roles', () => {
    expect(permissionsOf([])).toEqual([]);
  });

  it('gives an IT admin every permission', () => {
    expect(permissionsOf(['it_admin'])).toEqual([...PERMISSIONS]);
  });

  it('gives an admin everything except the platform', () => {
    expect(permissionsOf(['admin'])).toEqual(PERMISSIONS.filter((p) => p !== 'platform.manage'));
  });

  it('keeps an author to courses', () => {
    expect(permissionsOf(['author'])).toEqual(['courses.manage']);
  });

  it('lets a manager see people and progress, not change them', () => {
    expect(permissionsOf(['manager'])).toEqual(['people.read', 'progress.read']);
  });

  it('lets an auditor see people, progress and the audit log, and nothing else', () => {
    expect(permissionsOf(['auditor'])).toEqual(['people.read', 'progress.read', 'audit.read']);
  });

  // Which learner data leaves the LMS is a privacy decision, so authors and managers don't get it.
  it.each([
    { roles: ['it_admin'], may: true },
    { roles: ['admin'], may: true },
    { roles: ['author', 'manager', 'auditor'], may: false },
  ])('lets $roles set what an item may know: $may', ({ roles, may }) => {
    expect(permissionsOf(roles).includes('context.manage')).toBe(may);
  });

  it('keeps the platform to the IT admin', () => {
    expect(permissionsOf(['admin', 'author', 'manager', 'auditor'])).not.toContain(
      'platform.manage',
    );
  });

  it('adds the roles together without repeats, in the order of the permission list', () => {
    const both = permissionsOf(['manager', 'author', 'manager']);
    expect(both).toEqual(['people.read', 'courses.manage', 'progress.read']);
  });

  it.each(['owner', 'learner', '', 'constructor', '__proto__', 'toString'])(
    'gives nothing for the unknown role name %j',
    (name) => {
      expect(permissionsOf([name])).toEqual([]);
    },
  );
});

describe('the role list', () => {
  it('maps every role, and only to known permissions', () => {
    for (const role of ROLES) {
      expect(ROLE_PERMISSIONS[role].length).toBeGreaterThan(0);
      expect(PERMISSIONS).toEqual(expect.arrayContaining([...ROLE_PERMISSIONS[role]]));
    }
  });
});

describe('the roles that need a one-time code', () => {
  it('are the two that change things, and the one that reads the whole audit log', () => {
    expect(ROLES.filter(needsCode)).toEqual(['it_admin', 'admin', 'auditor']);
  });
});
