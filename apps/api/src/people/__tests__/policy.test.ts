import { describe, expect, it } from 'vitest';
import { ROLES } from '@open-lms/contracts';
import { peoplePolicy } from '../policy.js';

const people = peoplePolicy('people.manage');
const roles = peoplePolicy('roles.manage');

describe('who may make a change at all', () => {
  it.each([
    [['it_admin'], true],
    [['admin'], true],
    [['manager'], false],
    [['author'], false],
    [['auditor'], false],
    [[], false],
    [['made_up'], false],
  ])('someone holding %j: %s', (held, allowed) => {
    expect(people.mayAct(held)).toBe(allowed);
  });
});

describe('who may change whom', () => {
  it.each([
    ['an IT admin', ['it_admin'], 'an IT admin', ['it_admin'], true],
    ['an IT admin', ['it_admin'], 'an admin', ['admin'], true],
    ['an admin', ['admin'], 'an admin', ['admin'], true],
    ['an admin', ['admin'], 'an author and manager', ['author', 'manager'], true],
    ['an admin', ['admin'], 'someone with no role', [], true],
    ['an admin', ['admin'], 'an IT admin', ['it_admin'], false],
    ['an admin', ['admin'], 'an IT admin who is also an author', ['author', 'it_admin'], false],
  ])('%s may change %3$s: %5$s', (_a, actor, _t, target, allowed) => {
    expect(people.mayManage(actor, target)).toBe(allowed);
  });
});

describe('who may give or take away a role', () => {
  it('lets an IT admin assign every role', () => {
    expect(ROLES.filter((role) => roles.mayAssign(['it_admin'], role))).toEqual([...ROLES]);
  });

  it('lets an admin assign every role except IT admin', () => {
    expect(ROLES.filter((role) => roles.mayAssign(['admin'], role))).toEqual([
      'admin',
      'author',
      'manager',
      'auditor',
    ]);
  });

  it('lets nobody without a role assign admin', () => {
    expect(roles.mayAssign([], 'admin')).toBe(false);
  });
});

describe('the roles that manage roles', () => {
  it.each([
    [['it_admin'], true],
    [['admin'], true],
    [['author', 'manager'], false],
    [['auditor'], false],
    [[], false],
  ])('%j: %s', (held, manages) => {
    expect(roles.canManageRoles(held)).toBe(manages);
  });

  it('protects the IT admin role', () => {
    expect(roles.protectedRole).toBe('it_admin');
  });
});
