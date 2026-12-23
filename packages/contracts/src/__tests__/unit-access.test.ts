import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  ROLES,
  UNIT_PERMISSIONS,
  UNIT_ROLES,
  unitPermissionsOf,
} from '../access.js';

describe('roles held over one unit', () => {
  it('are only manager', () => {
    expect(UNIT_ROLES).toEqual(['manager']);
  });

  it('let a manager see the people of the unit and how they are doing', () => {
    expect(unitPermissionsOf('manager')).toEqual(['people.read', 'progress.read']);
  });

  it.each(ROLES.filter((role) => role !== 'manager'))('give nothing as %s', (role) => {
    expect(unitPermissionsOf(role)).toEqual([]);
  });

  it.each(['owner', '', 'constructor', '__proto__', 'toString'])(
    'give nothing for the unknown role name %j',
    (name) => {
      expect(unitPermissionsOf(name)).toEqual([]);
    },
  );

  it('never give more than the same role gives across the organisation', () => {
    for (const role of UNIT_ROLES) {
      expect(ROLE_PERMISSIONS[role]).toEqual(expect.arrayContaining(unitPermissionsOf(role)));
    }
  });
});

describe('permissions that can be held over one unit', () => {
  it('are known permissions', () => {
    expect(PERMISSIONS).toEqual(expect.arrayContaining([...UNIT_PERMISSIONS]));
  });

  it.each(PERMISSIONS.filter((permission) => permission.endsWith('.manage')))(
    'do not include %s',
    (permission) => {
      expect(UNIT_PERMISSIONS).not.toContain(permission);
    },
  );

  it('do not include reading the audit log', () => {
    expect(UNIT_PERMISSIONS).not.toContain('audit.read');
  });
});
