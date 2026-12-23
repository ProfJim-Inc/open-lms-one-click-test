// @vitest-environment node
import type { Role } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson, held } from '../../../../../../test/people';
import {
  abilitiesFor,
  canChangeInvite,
  changedBehindYou,
  isWaiting,
  roleBlocked,
  whyConflict,
  whyForbidden,
  type PersonAction,
  type RoleBlock,
  type Viewer,
} from '../rules';

const viewer = (...roles: Role[]): Viewer => personWith(...roles);
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const someone = (...roles: Role[]) =>
  aPerson({ id: OTHER_ID, roles: roles.map((role) => held(role)) });
const DEACTIVATE: PersonAction = { kind: 'deactivate' };
const give = (role: Role): PersonAction => ({ kind: 'give_role', role });
const remove = (role: Role): PersonAction => ({ kind: 'remove_role', role });
const edit = (changes: { displayName?: string; email?: string }): PersonAction => ({
  kind: 'edit',
  changes,
});

describe('why the API said no (403), in the order the API checks', () => {
  it('is a lost permission when the viewer no longer may manage people', () => {
    expect(whyForbidden(DEACTIVATE, viewer('manager'), someone())).toBe('permission_lost');
  });

  it('is a lost permission for a role change when the viewer no longer may manage roles', () => {
    expect(whyForbidden(give('author'), viewer('manager'), someone())).toBe('permission_lost');
  });

  it('is "above you" for any change to a person who may do more', () => {
    const admin = viewer('admin');
    const actions = [DEACTIVATE, edit({ displayName: 'x' }), give('author'), remove('it_admin')];
    expect(actions.map((action) => whyForbidden(action, admin, someone('it_admin')))).toEqual([
      'above_you',
      'above_you',
      'above_you',
      'above_you',
    ]);
  });

  it('is "yourself" when the viewer deactivates their own account', () => {
    const me = viewer('admin');
    expect(whyForbidden(DEACTIVATE, me, aPerson({ id: me.id, roles: [held('admin')] }))).toBe(
      'yourself',
    );
  });

  it('is "role above you" when the role allows more than the viewer may do', () => {
    expect(whyForbidden(give('it_admin'), viewer('admin'), someone())).toBe('role_above_you');
  });

  it('is "your own last role" when the viewer removes a role from themself', () => {
    const me = viewer('admin');
    const myself = aPerson({ id: me.id, roles: [held('admin')] });
    expect(whyForbidden(remove('admin'), me, myself)).toBe('own_admin_role');
  });

  it('gives no made-up reason when none of the rules explains it', () => {
    expect(whyForbidden(give('author'), viewer('admin'), someone())).toBe('not_allowed');
  });

  it('judges by the permissions the API reported, not by role names', () => {
    const custom: Viewer = { id: 'x', permissions: ['people.read', 'people.manage'] };
    expect(whyForbidden(DEACTIVATE, custom, someone('manager'))).toBe('above_you');
  });
});

describe('why the API said no (409)', () => {
  it('is the last IT admin when deactivating', () => {
    expect(whyConflict(DEACTIVATE, someone('it_admin'))).toBe('last_it_admin');
  });

  it('is the last IT admin when removing a role', () => {
    expect(whyConflict(remove('it_admin'), someone('it_admin'))).toBe('last_it_admin');
  });

  it('is a fixed email when the person has signed in', () => {
    const target = aPerson({ hasSignedIn: true });
    expect(whyConflict(edit({ email: 'new@example.org' }), target)).toBe('email_fixed');
  });

  it('is an email already used when the person has never signed in', () => {
    const target = aPerson({ hasSignedIn: false, status: 'invited' });
    expect(whyConflict(edit({ email: 'new@example.org' }), target)).toBe('email_taken');
  });

  it('gives no made-up reason for a conflict it cannot explain', () => {
    expect(whyConflict(edit({ displayName: 'x' }), aPerson())).toBe('conflict');
    expect(whyConflict(give('author'), aPerson())).toBe('conflict');
  });

  it('is the person being deactivated when a role was given to them', () => {
    expect(whyConflict(give('author'), aPerson({ status: 'deactivated' }))).toBe('deactivated');
  });
});

describe('what the viewer can do with a person, before any click', () => {
  it('lets someone with people.manage edit and change the status', () => {
    expect(abilitiesFor(viewer('admin'), someone())).toMatchObject({
      canEdit: true,
      canSetStatus: true,
      locked: null,
    });
  });

  it('gives a manager nothing to change', () => {
    expect(abilitiesFor(viewer('manager'), someone())).toEqual({
      canEdit: false,
      canSetStatus: false,
      canManageRoles: false,
      deactivateBlocked: null,
      locked: null,
    });
  });

  it('shows role controls only with roles.manage', () => {
    const peopleOnly: Viewer = { id: 'x', permissions: ['people.read', 'people.manage'] };
    expect(abilitiesFor(peopleOnly, someone()).canManageRoles).toBe(false);
    expect(abilitiesFor(viewer('admin'), someone()).canManageRoles).toBe(true);
  });

  it('locks a person who may do more than the viewer', () => {
    expect(abilitiesFor(viewer('admin'), someone('it_admin'))).toEqual({
      canEdit: false,
      canSetStatus: false,
      canManageRoles: false,
      deactivateBlocked: null,
      locked: 'above_you',
    });
  });

  it('does not lock a person for a viewer who can only read', () => {
    expect(abilitiesFor(viewer('manager'), someone('it_admin')).locked).toBeNull();
  });

  it('does not lock a person over a role name this build does not know', () => {
    const target = aPerson({ id: OTHER_ID, roles: [held('librarian')] });
    expect(abilitiesFor(viewer('admin'), target).locked).toBeNull();
  });

  it('blocks deactivating yourself, and nothing else on your own page', () => {
    const me = viewer('admin');
    const mine = abilitiesFor(me, aPerson({ id: me.id, roles: [held('admin')] }));
    expect(mine).toMatchObject({
      canEdit: true,
      canSetStatus: true,
      deactivateBlocked: 'yourself',
    });
  });
});

describe('whether one role can be switched', () => {
  it('can, for a role within what the viewer may do', () => {
    expect(roleBlocked(viewer('admin'), someone(), 'author')).toBeNull();
  });

  it('cannot, for a role that allows more than the viewer may do', () => {
    expect(roleBlocked(viewer('admin'), someone(), 'it_admin')).toBe('role_above_you');
  });

  it('cannot, for a role held only through another source', () => {
    const target = aPerson({ id: OTHER_ID, roles: [held('author', 'scim')] });
    expect(roleBlocked(viewer('admin'), target, 'author')).toBe('not_by_hand');
  });

  it('can, for a role an admin gave that another source also gives', () => {
    const target = aPerson({ id: OTHER_ID, roles: [held('author', 'manual', 'scim')] });
    expect(roleBlocked(viewer('admin'), target, 'author')).toBeNull();
  });

  it('does not guess at the last IT admin', () => {
    expect(roleBlocked(viewer('it_admin'), someone('it_admin'), 'it_admin')).toBeNull();
  });

  it('can be switched off, but not on, for a deactivated person', () => {
    const gone = aPerson({ id: OTHER_ID, status: 'deactivated', roles: [held('author')] });
    expect(roleBlocked(viewer('admin'), gone, 'author')).toBeNull();
    expect(roleBlocked(viewer('admin'), gone, 'manager')).toBe('deactivated');
  });
});

// Who looks, at whose page, which switch, and why it is off (null: it can be used).
const SWITCHES: [Role, 'own' | 'another', Role, RoleBlock | null][] = [
  ['admin', 'own', 'it_admin', 'role_above_you'],
  ['admin', 'own', 'admin', 'own_last_manager'],
  ['admin', 'own', 'author', null],
  ['admin', 'own', 'manager', null],
  ['it_admin', 'own', 'it_admin', 'own_last_manager'],
  ['it_admin', 'own', 'admin', null],
  ['it_admin', 'own', 'author', null],
  ['admin', 'another', 'it_admin', 'role_above_you'],
  ['admin', 'another', 'admin', null],
  ['admin', 'another', 'author', null],
  ['it_admin', 'another', 'it_admin', null],
  ['it_admin', 'another', 'admin', null],
];

describe('each role switch, by who looks at whose page', () => {
  it.each(SWITCHES)('%s on their %s page: %s is %s', (role, whose, switched, block) => {
    const me = viewer(role);
    const id = whose === 'own' ? me.id : OTHER_ID;
    const shown = aPerson({ id, roles: [held(role), held('author')] });
    expect(roleBlocked(me, shown, switched)).toBe(block);
  });

  it('leaves an own role on that another role still backs up', () => {
    const me = viewer('it_admin', 'admin');
    const myself = aPerson({ id: me.id, roles: [held('it_admin'), held('admin')] });
    expect(roleBlocked(me, myself, 'admin')).toBeNull();
    expect(roleBlocked(me, myself, 'it_admin')).toBeNull();
  });

  it('leaves an own role on that a sync also gives, since it stays', () => {
    const me = viewer('admin');
    const myself = aPerson({ id: me.id, roles: [held('admin', 'manual', 'scim')] });
    expect(roleBlocked(me, myself, 'admin')).toBeNull();
  });
});

describe('whether someone else changed the person meanwhile', () => {
  const shown = aPerson({ roles: [held('manager')] });

  it('is not so when the answer is what was shown plus the viewer’s own change', () => {
    const fresh = aPerson({ status: 'deactivated', roles: [held('manager')] });
    expect(changedBehindYou(shown, DEACTIVATE, fresh)).toBe(false);
  });

  it('is so when the answer holds a change the viewer did not make', () => {
    const fresh = aPerson({
      status: 'deactivated',
      displayName: 'Renamed',
      roles: [held('manager')],
    });
    expect(changedBehindYou(shown, DEACTIVATE, fresh)).toBe(true);
  });

  it('expects a given role to be held by hand', () => {
    const fresh = aPerson({ roles: [held('author'), held('manager')] });
    expect(changedBehindYou(shown, give('author'), fresh)).toBe(false);
  });

  it('expects a removed role to stay when another source gives it', () => {
    const both = aPerson({ roles: [held('author', 'manual', 'scim')] });
    const fresh = aPerson({ roles: [held('author', 'scim')] });
    expect(changedBehindYou(both, remove('author'), fresh)).toBe(false);
  });

  it('expects a removed role to go when only an admin gave it', () => {
    expect(changedBehindYou(shown, remove('manager'), aPerson())).toBe(false);
  });

  it('expects an edit to change only the fields sent, with the email in lower case', () => {
    const invited = aPerson({ status: 'invited', hasSignedIn: false });
    const fresh = aPerson({ status: 'invited', hasSignedIn: false, email: 'new@example.org' });
    expect(changedBehindYou(invited, edit({ email: ' New@Example.org ' }), fresh)).toBe(false);
  });

  it('expects a reactivated person who never signed in to be invited', () => {
    const off = aPerson({ status: 'deactivated', hasSignedIn: false });
    const fresh = aPerson({ status: 'invited', hasSignedIn: false });
    expect(changedBehindYou(off, { kind: 'reactivate' }, fresh)).toBe(false);
  });

  it('ignores the time of the last change', () => {
    const fresh = aPerson({ updatedAt: '2026-12-01T10:00:00.000Z', roles: [held('manager')] });
    expect(changedBehindYou(shown, null, fresh)).toBe(false);
  });

  it('ignores the order the roles come in', () => {
    const before = aPerson({ roles: [held('author'), held('manager')] });
    const after = aPerson({ roles: [held('manager'), held('author')] });
    expect(changedBehindYou(before, null, after)).toBe(false);
  });

  it('notices a person who signed in meanwhile', () => {
    const invited = aPerson({ status: 'invited', hasSignedIn: false });
    expect(changedBehindYou(invited, null, aPerson())).toBe(true);
  });
});

describe('the invite of a person who has yet to sign in', () => {
  const waiting = (...roles: Role[]) =>
    aPerson({
      id: OTHER_ID,
      status: 'invited',
      hasSignedIn: false,
      roles: roles.map((role) => held(role)),
    });

  it('is waited on only by someone invited who has never signed in', () => {
    expect(isWaiting(waiting())).toBe(true);
    expect(isWaiting(someone())).toBe(false);
    expect(isWaiting(aPerson({ status: 'deactivated', hasSignedIn: false }))).toBe(false);
  });

  it('can be sent, sent again or cancelled by a person who may manage people', () => {
    expect(canChangeInvite(viewer('admin'), waiting())).toBe(true);
    expect(canChangeInvite(viewer('admin'), waiting('manager'))).toBe(true);
  });

  it('is not offered for a person who may do more than the viewer: the API would refuse', () => {
    expect(canChangeInvite(viewer('admin'), waiting('it_admin'))).toBe(false);
    expect(canChangeInvite(viewer('it_admin'), waiting('it_admin'))).toBe(true);
  });

  it('is not offered to a viewer who may only read people', () => {
    expect(canChangeInvite(viewer('manager'), waiting())).toBe(false);
  });

  it('is not offered for anyone who is not waiting to sign in', () => {
    expect(canChangeInvite(viewer('admin'), someone())).toBe(false);
    expect(
      canChangeInvite(viewer('admin'), aPerson({ status: 'deactivated', hasSignedIn: false })),
    ).toBe(false);
  });
});
