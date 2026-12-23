import { describe, expect, it } from 'vitest';
import { MeResponse } from '../api.js';

const me = {
  id: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01',
  organisationId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a02',
  email: 'ada@example.test',
  displayName: 'Ada',
  roles: [],
  permissions: [],
};
const held = {
  orgUnitId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03',
  role: 'manager',
  permissions: ['people.read', 'progress.read'],
};

describe('MeResponse, for roles held over a unit', () => {
  it('still reads an answer without them', () => {
    expect(MeResponse.parse(me)).toEqual(me);
  });

  it('reads each role with its unit and what it gives there', () => {
    expect(MeResponse.parse({ ...me, unitRoles: [held] }).unitRoles).toEqual([held]);
  });

  it('refuses a permission that cannot be held over a unit', () => {
    const wrong = { ...held, permissions: ['roles.manage'] };
    expect(MeResponse.safeParse({ ...me, unitRoles: [wrong] }).success).toBe(false);
  });
});
