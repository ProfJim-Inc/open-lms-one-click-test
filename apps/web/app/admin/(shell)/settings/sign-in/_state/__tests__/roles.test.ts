import { PERMISSIONS } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { rolesToGive } from '../roles';

describe('the roles a person may tie to a group', () => {
  it('is every role for a person who may do everything', () => {
    expect(rolesToGive(PERMISSIONS)).toEqual(['it_admin', 'admin', 'author', 'manager', 'auditor']);
  });

  it('leaves out a role that allows more than the person may do, as the API does', () => {
    const admin = PERMISSIONS.filter((permission) => permission !== 'platform.manage');
    expect(rolesToGive(admin)).toEqual(['admin', 'author', 'manager', 'auditor']);
    expect(rolesToGive(['roles.manage', 'courses.manage'])).toEqual(['author']);
  });
});
