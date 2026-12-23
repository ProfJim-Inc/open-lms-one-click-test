import { ROLES, type Person, type Role, type UnitRoleHolder } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson, held } from '../../../../../../test/people';
import type { Viewer } from '../../../people/_person/rules';
import { giveBlocked, giveBlockedFor, giveManagerBlocked, removeBlocked } from '../holders';

const viewerWith = (...roles: Role[]): Viewer => {
  const me = personWith(...roles);
  return { id: me.id, permissions: me.permissions };
};
const IT_ADMIN = viewerWith('it_admin');
const ADMIN = viewerWith('admin');
const MANAGER = viewerWith('manager');
const holding = (...roles: ReturnType<typeof held>[]): Person => aPerson({ roles });
const ownself = (viewer: Viewer, ...roles: ReturnType<typeof held>[]): Person =>
  aPerson({ id: viewer.id, roles });

describe('removing a role from a holder', () => {
  it('is offered for a role given by hand to someone the viewer may change', () => {
    expect(removeBlocked(ADMIN, holding(held('author')), 'author')).toBeNull();
  });

  it('is not offered to a viewer who cannot manage roles', () => {
    expect(removeBlocked(MANAGER, holding(held('author')), 'author')).toBe('no_permission');
  });

  it('is not offered on someone who may do more than the viewer', () => {
    const itAdmin = holding(held('it_admin'), held('author'));
    expect(removeBlocked(ADMIN, itAdmin, 'author')).toBe('above_you');
  });

  it('is not offered for a role that allows more than the viewer', () => {
    expect(removeBlocked(ADMIN, holding(held('admin')), 'it_admin')).toBe('role_above_you');
  });

  it('is not offered for a role only a sync gave', () => {
    expect(removeBlocked(ADMIN, holding(held('author', 'scim')), 'author')).toBe('not_by_hand');
  });

  it('is not offered on the viewer own last role that manages roles', () => {
    expect(removeBlocked(ADMIN, ownself(ADMIN, held('admin')), 'admin')).toBe('own_last_manager');
  });

  it('is offered on an own role when another one still manages roles', () => {
    const both = ownself(IT_ADMIN, held('it_admin'), held('admin'));
    expect(removeBlocked(IT_ADMIN, both, 'admin')).toBeNull();
  });

  it('is offered on an own role a sync also gives, since it stays', () => {
    const synced = ownself(ADMIN, held('admin', 'manual', 'scim'));
    expect(removeBlocked(ADMIN, synced, 'admin')).toBeNull();
  });

  it('is offered on an own role that does not manage roles', () => {
    expect(
      removeBlocked(ADMIN, ownself(ADMIN, held('admin'), held('author')), 'author'),
    ).toBeNull();
  });
});

describe('giving a role', () => {
  it('is open to a viewer who holds everything the role gives', () => {
    expect(giveBlocked(ADMIN, 'admin')).toBeNull();
    expect(giveBlocked(ADMIN, 'manager')).toBeNull();
  });

  it('is closed for a role above the viewer', () => {
    expect(giveBlocked(ADMIN, 'it_admin')).toBe('role_above_you');
  });

  it('is closed to a viewer who cannot manage roles', () => {
    expect(giveBlocked(MANAGER, 'manager')).toBe('no_permission');
  });

  it('is closed for someone who may do more than the viewer', () => {
    expect(giveBlockedFor(ADMIN, holding(held('it_admin')), 'author')).toBe('above_you');
  });

  it('is closed for someone who already has it by hand', () => {
    expect(giveBlockedFor(ADMIN, holding(held('author')), 'author')).toBe('already_held');
  });

  it('is open for someone who has it only from a sync', () => {
    expect(giveBlockedFor(ADMIN, holding(held('author', 'scim')), 'author')).toBeNull();
  });

  it('is closed for a deactivated person, whatever the role', () => {
    const gone = aPerson({ status: 'deactivated' });
    expect(ROLES.map((role) => giveBlockedFor(IT_ADMIN, gone, role))).toEqual(
      ROLES.map(() => 'deactivated'),
    );
  });

  it('says a role is above the viewer before anything about the person', () => {
    expect(giveBlockedFor(ADMIN, aPerson({ status: 'deactivated' }), 'it_admin')).toBe(
      'role_above_you',
    );
  });
});

const managing = (person: Person, ...sources: string[]): UnitRoleHolder => ({
  id: person.id,
  displayName: person.displayName,
  email: person.email,
  status: person.status,
  roles: sources.map((source) => ({
    role: 'manager',
    source,
    givenAt: '2026-09-14T09:00:00.000Z',
  })),
});

describe('making someone a manager of a unit', () => {
  const someone = holding();

  it('is open for a person the viewer may change who does not manage it yet', () => {
    expect(giveManagerBlocked(ADMIN, someone, [])).toBeNull();
  });

  it('is closed for someone who already manages it by hand', () => {
    expect(giveManagerBlocked(ADMIN, someone, [managing(someone, 'manual')])).toBe('already_held');
  });

  it('is open for someone who manages it only through a sign-in group', () => {
    expect(giveManagerBlocked(ADMIN, someone, [managing(someone, 'idp-group:7')])).toBeNull();
  });

  it('is open when only other people manage it', () => {
    const other = aPerson({ id: '22222222-2222-4222-8222-222222222222' });
    expect(giveManagerBlocked(ADMIN, someone, [managing(other, 'manual')])).toBeNull();
  });

  it('is closed for a deactivated person', () => {
    expect(giveManagerBlocked(ADMIN, aPerson({ status: 'deactivated' }), [])).toBe('deactivated');
  });

  // Who looks, what the person holds across the organisation, and why they cannot be picked.
  it.each<[Role, Role[], string | null]>([
    ['it_admin', ['it_admin'], null],
    ['it_admin', ['admin'], null],
    ['it_admin', [], null],
    ['admin', ['it_admin'], 'above_you'],
    ['admin', ['admin'], null],
    ['admin', ['author'], null],
    ['admin', [], null],
    ['manager', [], 'no_permission'],
    ['author', [], 'no_permission'],
  ])('by a viewer who is %s, for a person holding %j: %s', (viewer, roles, block) => {
    const person = holding(...roles.map((role) => held(role)));
    expect(giveManagerBlocked(viewerWith(viewer), person, [])).toBe(block);
  });
});
