import { describe, expect, it } from 'vitest';
import { PersonUnitRoleList } from '../people.js';

const HELD = {
  orgUnitId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01',
  unitName: 'Sales',
  role: 'manager',
  sources: ['manual'],
};

describe('PersonUnitRoleList', () => {
  it('takes each role over a unit with the unit name and who gave it', () => {
    expect(PersonUnitRoleList.parse({ items: [HELD], more: false })).toEqual({
      items: [HELD],
      more: false,
    });
  });

  it('takes a role name this build does not know', () => {
    expect(
      PersonUnitRoleList.safeParse({ items: [{ ...HELD, role: 'coach' }], more: true }),
    ).toMatchObject({
      success: true,
    });
  });

  it.each(['orgUnitId', 'unitName', 'role', 'sources'])('refuses a role without %s', (field) => {
    const { [field]: _left, ...rest } = HELD as Record<string, unknown>;
    expect(PersonUnitRoleList.safeParse({ items: [rest], more: false }).success).toBe(false);
  });
});
