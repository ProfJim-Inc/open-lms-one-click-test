import { PERMISSIONS, ROLE_PERMISSIONS, ROLES } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { MATRIX, MATRIX_ROLES } from '../matrix';
import { learnerCount, learnerText } from '../screen';

describe('who can do what', () => {
  it('has the rows of the design, learning first', () => {
    expect(MATRIX.map((row) => row.label)).toEqual([
      'Take courses',
      'See progress',
      'Assign courses',
      'Add courses',
      'People, teams and roles',
      'Platform settings',
      'Audit log',
    ]);
    expect(MATRIX.filter((row) => row.everyone).map((row) => row.label)).toEqual(['Take courses']);
  });

  it('puts every permission in exactly one row', () => {
    expect(MATRIX.flatMap((row) => row.permissions).sort()).toEqual([...PERMISSIONS].sort());
  });

  it.each(ROLES)('ticks a row only when %s may do all of it', (role) => {
    for (const { permissions, cells } of MATRIX) {
      const held = permissions.filter((one) => ROLE_PERMISSIONS[role].includes(one));
      expect(cells[role] === 'all').toBe(held.length === permissions.length);
      expect(cells[role] === 'none').toBe(held.length === 0 && permissions.length > 0);
    }
  });

  it('says Read for those who see people and change none', () => {
    const row = MATRIX.find(({ label }) => label === 'People, teams and roles');
    expect(row?.cells).toEqual({
      it_admin: 'all',
      admin: 'all',
      author: 'none',
      manager: 'read',
      auditor: 'read',
    });
  });

  it('has a column for every role, from the one that adds least, with the auditor last', () => {
    expect(MATRIX_ROLES).toEqual(['manager', 'author', 'admin', 'it_admin', 'auditor']);
  });
});

describe('how many can learn, in words', () => {
  it('is a number, or Everyone when it is not known', () => {
    expect([learnerCount(1284), learnerCount(null)]).toEqual(['1,284', 'Everyone']);
    expect([learnerText(1), learnerText(null)]).toEqual(['1 person', 'Everyone']);
  });
});
