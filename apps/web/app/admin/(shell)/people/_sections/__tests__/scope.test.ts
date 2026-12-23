// @vitest-environment node
import type { Role } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aChild, aUnit } from '../../../../../../test/org-units';
import { seesPeopleOf } from '../scope';

const DIVISION = aUnit({ name: 'Northwind operations' });
const TEAM = aChild(DIVISION, { name: 'Harbour team' });
const OTHER = aUnit({ name: 'Mill team', kind: 'team' });

const managerOver = (orgUnitId: string) => ({
  ...personWith(),
  unitRoles: [
    { orgUnitId, role: 'manager', permissions: ['people.read', 'progress.read'] as const },
  ],
});

describe('who may open the people of a unit', () => {
  it.each<Role>(['it_admin', 'admin', 'manager'])('a %s across the organisation', (role) => {
    expect(seesPeopleOf(personWith(role), TEAM)).toBe(true);
  });

  it('a manager over this unit', () => {
    expect(seesPeopleOf(managerOver(TEAM.id), TEAM)).toBe(true);
  });

  it('a manager over a unit above it', () => {
    expect(seesPeopleOf(managerOver(DIVISION.id), TEAM)).toBe(true);
  });

  it('not a manager over another unit', () => {
    expect(seesPeopleOf(managerOver(OTHER.id), TEAM)).toBe(false);
  });

  it('not a manager over a unit below it', () => {
    expect(seesPeopleOf(managerOver(TEAM.id), DIVISION)).toBe(false);
  });

  it('not a role over the unit that gives no sight of its people', () => {
    const viewer = { ...personWith(), unitRoles: [{ orgUnitId: TEAM.id, permissions: [] }] };
    expect(seesPeopleOf(viewer, TEAM)).toBe(false);
  });

  it.each<[string, Role[]]>([
    ['a creator', ['author']],
    ['a learner', []],
  ])('not %s', (_name, roles) => {
    expect(seesPeopleOf(personWith(...roles), TEAM)).toBe(false);
  });
});
