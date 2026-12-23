// @vitest-environment node
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, type Role } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import type { Me, MeResult } from '../../../_api/me';
import { entryByKey } from '../../_menu/menu';
import { decidePage, decideSection, decideShell } from '../decide';

function me(...roles: Role[]): Me {
  return {
    id: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
    organisationId: '9b2f6c1e-1d7a-4a39-8a44-6f6f3a2b7c22',
    email: 'someone@example.org',
    displayName: 'Someone',
    roles: ROLES.filter((role) => roles.includes(role)),
    permissions: PERMISSIONS.filter((permission) =>
      roles.some((role) => ROLE_PERMISSIONS[role].includes(permission)),
    ),
  };
}

const ok = (...roles: Role[]): MeResult => ({ kind: 'ok', me: me(...roles) });
const stateOf = (result: MeResult) => decideShell(result);
const PEOPLE = entryByKey('people');
const ROLES_PAGE = entryByKey('roles');

describe('the shell', () => {
  it('is drawn for a signed-in person with admin access', () => {
    expect(stateOf(ok('manager')).kind).toBe('shell');
  });

  it('is not drawn for a person with no admin permission: they get the no-access state', () => {
    expect(stateOf(ok())).toEqual({
      kind: 'state',
      state: { kind: 'no_admin_access', requestId: null },
    });
  });

  it.each([
    ['local', 'admin_needs_code'],
    ['school', 'school_admin_needs_code'],
  ] as const)('says so when a %s sign-in holds back an admin role', (adminNeedsCode, kind) => {
    const held: MeResult = { kind: 'ok', me: { ...me(), adminNeedsCode } };
    const needsCode = { kind: 'state', state: { kind, requestId: null } };
    expect(stateOf(held)).toEqual(needsCode);
    expect(decidePage(held, PEOPLE)).toEqual(needsCode);
  });

  it('is still drawn for what the other roles of that person open', () => {
    const manager: MeResult = { kind: 'ok', me: { ...me('manager'), adminNeedsCode: 'local' } };
    expect(stateOf(manager).kind).toBe('shell');
    expect(decidePage(manager, ROLES_PAGE).kind).toBe('page_refused');
  });

  it.each([
    ['signed_out', 'signed_out'],
    ['not_registered', 'not_registered'],
    ['email_not_verified', 'email_not_verified'],
    ['deactivated', 'deactivated'],
    ['forbidden', 'no_admin_access'],
  ] as const)('turns %s into the %s state', (kind, expected) => {
    expect(stateOf({ kind })).toEqual({
      kind: 'state',
      state: { kind: expected, requestId: null },
    });
  });

  it('turns an unavailable sign-in server into its own retry state', () => {
    expect(stateOf({ kind: 'unavailable', reason: 'auth' })).toMatchObject({
      state: { kind: 'auth_unavailable' },
    });
  });

  it('turns a network failure into the unreachable retry state', () => {
    expect(stateOf({ kind: 'unavailable', reason: 'network' })).toMatchObject({
      state: { kind: 'unreachable' },
    });
  });

  it('turns a missing setting into its own state, with the reference from the log', () => {
    expect(stateOf({ kind: 'not_configured', reference: 'config-1a2b3c4d' })).toEqual({
      kind: 'state',
      state: { kind: 'not_configured', requestId: 'config-1a2b3c4d' },
    });
  });

  it('keeps the request id of a generic error', () => {
    expect(stateOf({ kind: 'error', requestId: 'req-42' })).toEqual({
      kind: 'state',
      state: { kind: 'error', requestId: 'req-42' },
    });
  });
});

describe('a page', () => {
  it('renders for a person who holds its permission', () => {
    expect(decidePage(ok('manager'), PEOPLE).kind).toBe('allow');
  });

  it('is refused on a direct visit without its permission', () => {
    expect(decidePage(ok('manager'), ROLES_PAGE).kind).toBe('page_refused');
  });

  it('is refused to a person with no admin access, with the no-access state', () => {
    expect(decidePage(ok(), PEOPLE)).toMatchObject({ state: { kind: 'no_admin_access' } });
  });

  it.each([
    'signed_out',
    'not_registered',
    'email_not_verified',
    'deactivated',
    'forbidden',
  ] as const)('never renders when /me answered %s', (kind) => {
    expect(decidePage({ kind }, PEOPLE).kind).toBe('state');
  });

  it('never renders when the sign-in server is unavailable', () => {
    expect(decidePage({ kind: 'unavailable', reason: 'auth' }, PEOPLE).kind).toBe('state');
  });

  it('never renders after a generic error', () => {
    expect(decidePage({ kind: 'error', requestId: null }, PEOPLE).kind).toBe('state');
  });

  it('with no entry (the not-found page) still needs admin access', () => {
    expect(decidePage(ok(), null).kind).toBe('state');
  });

  it('with no entry renders for a person with admin access', () => {
    expect(decidePage(ok('author'), null).kind).toBe('allow');
  });

  it.each([
    ['it_admin', ['people', 'organisation', 'courses', 'analytics', 'roles', 'sign-in', 'audit']],
    ['admin', ['people', 'organisation', 'courses', 'analytics', 'roles', 'sign-in', 'audit']],
    ['author', ['courses']],
    ['manager', ['people', 'organisation', 'analytics']],
  ] as const)('allows %s exactly these section pages: %j', (role, expected) => {
    const sections = [
      'people',
      'organisation',
      'courses',
      'analytics',
      'roles',
      'sign-in',
      'audit',
    ];
    const allowed = sections.filter(
      (key) => decidePage(ok(role), entryByKey(key)).kind === 'allow',
    );
    expect(allowed).toEqual(expected);
  });
});

describe("a section's own address", () => {
  it.each<[Role, string]>([
    ['it_admin', '/admin/settings/connectors'],
    ['admin', '/admin/settings/connectors'],
    ['auditor', '/admin/settings/audit-log'],
  ])('leads a person who is %s to the first of its pages they may open', (role, path) => {
    expect(decideSection(ok(role), 'settings')).toEqual({ kind: 'go', path });
  });

  it.each<Role>(['manager', 'author'])('is refused to a person who is %s', (role) => {
    expect(decideSection(ok(role), 'settings')).toEqual({ kind: 'page_refused' });
  });

  it('gives a person with no admin access the no-access state', () => {
    expect(decideSection(ok(), 'settings')).toEqual({
      kind: 'state',
      state: { kind: 'no_admin_access', requestId: null },
    });
  });

  it('leads nowhere for a signed-out person', () => {
    expect(decideSection({ kind: 'signed_out' }, 'settings')).toMatchObject({ kind: 'state' });
  });
});
