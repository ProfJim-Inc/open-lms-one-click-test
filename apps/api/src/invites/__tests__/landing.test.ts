import { ROLES } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { landingOf } from '../landing.js';

const UNIT = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a09';

describe('landingOf', () => {
  it('is the learner home for someone with no role', () => {
    expect(landingOf([])).toBe('/');
  });

  it.each(ROLES)('is the admin area for %s across the organisation', (role) => {
    expect(landingOf([{ role, orgUnitId: null }])).toBe('/admin');
  });

  it('is the admin area for a manager of one unit', () => {
    expect(landingOf([{ role: 'manager', orgUnitId: UNIT }])).toBe('/admin');
  });

  it.each([
    ['a role that gives nothing over a unit', [{ role: 'author', orgUnitId: UNIT }]],
    ['a role name nobody knows', [{ role: 'owner', orgUnitId: null }]],
    ['a name from the prototype', [{ role: 'constructor', orgUnitId: null }]],
  ])('is the learner home for %s', (_what, roles) => {
    expect(landingOf(roles)).toBe('/');
  });
});
