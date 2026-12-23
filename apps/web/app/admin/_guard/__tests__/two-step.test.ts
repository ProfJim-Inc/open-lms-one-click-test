// @vitest-environment node
import type { AdminNeedsCode, Role } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { personWith } from '../../../../test/me';
import type { Me, MeResult } from '../../../_api/me';
import { safeReturnTo } from '../../../_auth/return-to';
import { decideShell } from '../decide';
import {
  decideTwoStep,
  offersAdminArea,
  TWO_STEP_RETURN_PATH,
  twoStepSignInPath,
} from '../two-step';

const signedIn = (...roles: Role[]): MeResult => ({ kind: 'ok', me: personWith(...roles) });
const heldBack = (adminNeedsCode: AdminNeedsCode, ...roles: Role[]): MeResult => ({
  kind: 'ok',
  me: { ...personWith(...roles), adminNeedsCode },
});

describe('what to do about admin roles held back until a one-time code', () => {
  it('sends a person with nothing else to open through sign-in', () => {
    expect(decideTwoStep(heldBack('local'))).toBe('sign_in_again');
  });

  it('never sends a school account, whose code a person checks first', () => {
    expect(decideTwoStep(heldBack('school'))).toBe('none');
  });

  it.each<[string, AdminNeedsCode, Role]>([
    ['a manager', 'local', 'manager'],
    ['a creator', 'local', 'author'],
    ['a manager from a school sign-in', 'school', 'manager'],
  ])('lets %s in and tells them, instead of sending them away', (_who, signIn, role) => {
    expect(decideTwoStep(heldBack(signIn, role))).toBe('notice');
  });

  it.each<[string, MeResult]>([
    ['a person with no admin role', signedIn()],
    ['a manager whose roles are all there', signedIn('manager')],
    ['an admin who entered the code', signedIn('admin')],
    ['a signed-out person', { kind: 'signed_out' }],
    ['a person the API refuses', { kind: 'forbidden' }],
    ['anyone while the API is down', { kind: 'unavailable', reason: 'network' }],
  ])('does nothing for %s', (_who, result) => {
    expect(decideTwoStep(result)).toBe('none');
  });
});

describe('the shell, for a person whose admin role is held back', () => {
  it('still says why when they have nothing else to open: sending them on is a separate step', () => {
    expect(decideShell(heldBack('local'))).toEqual({
      kind: 'state',
      state: { kind: 'admin_needs_code', requestId: null },
    });
  });

  it('is still drawn for the sections their other roles open', () => {
    expect(decideShell(heldBack('local', 'manager')).kind).toBe('shell');
  });
});

describe('whether to offer a way into the admin area', () => {
  it.each<[string, Me]>([
    ['a person whose only admin role is held back', { ...personWith(), adminNeedsCode: 'local' }],
    ['the same person from a school sign-in', { ...personWith(), adminNeedsCode: 'school' }],
    ['a manager', personWith('manager')],
    ['an admin who entered the code', personWith('admin')],
  ])('offers it to %s', (_who, me) => {
    expect(offersAdminArea(me)).toBe(true);
  });

  it('does not offer it to a person with no admin role', () => {
    expect(offersAdminArea(personWith())).toBe(false);
  });
});

describe('the one try at sign-in', () => {
  it('asks sign-in to come back to the page that never sends anyone on again', () => {
    const url = new URL(twoStepSignInPath('/auth/sign-in'), 'http://lms.test');
    expect(url.pathname).toBe('/auth/sign-in');
    expect([...url.searchParams]).toEqual([['returnTo', TWO_STEP_RETURN_PATH]]);
  });

  it('comes back to a page sign-in accepts as part of this app', () => {
    expect(safeReturnTo(TWO_STEP_RETURN_PATH)).toBe(TWO_STEP_RETURN_PATH);
  });

  it('comes back outside the shell, whose pages are the ones that send people to sign-in', () => {
    expect(TWO_STEP_RETURN_PATH).toBe('/admin/two-step');
  });
});
