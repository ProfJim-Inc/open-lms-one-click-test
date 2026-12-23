// @vitest-environment node
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, type Role } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import type { Me } from '../../../_api/me';
import { initialLayoutFrom, nameOf, shellData, type ShellOptions } from '../shell-data';

function me(roles: Role[], extra: Partial<Me> = {}): Me {
  return {
    id: '5f0c2a52-8f0e-4d5e-9a57-2f1f8f0c0a11',
    organisationId: '9b2f6c1e-1d7a-4a39-8a44-6f6f3a2b7c22',
    email: 'asha.rao@example.org',
    displayName: 'Asha Rao',
    roles: ROLES.filter((role) => roles.includes(role)),
    permissions: PERMISSIONS.filter((permission) =>
      roles.some((role) => ROLE_PERMISSIONS[role].includes(permission)),
    ),
    ...extra,
  };
}

const OPTIONS: ShellOptions = { signOutPath: null, initialLayout: 'rail' };
const keysOf = (data: ReturnType<typeof shellData>): string[] =>
  data.groups.flatMap((group) => group.entries.map((entry) => entry.key));

const settingsOf = (person: Me) =>
  shellData(person, OPTIONS)
    .groups.flatMap((group) => [...group.entries])
    .find((entry) => entry.key === 'settings');

describe('shellData', () => {
  it('names the person by their display name', () => {
    expect(shellData(me(['manager']), OPTIONS).person.name).toBe('Asha Rao');
  });

  it('falls back to the email when there is no display name', () => {
    expect(nameOf(me(['manager'], { displayName: null }))).toBe('asha.rao@example.org');
  });

  it('falls back to the email when the display name is blank', () => {
    expect(nameOf(me(['manager'], { displayName: '   ' }))).toBe('asha.rao@example.org');
  });

  it('shows roles in plain words', () => {
    expect(shellData(me(['it_admin', 'author']), OPTIONS).person.roles).toEqual([
      'IT admin',
      'Creator',
    ]);
  });

  it.each<[Role, string[]]>([
    [
      'admin',
      ['overview', 'people', 'organisation', 'courses', 'analytics', 'roles', 'brand', 'settings'],
    ],
    ['author', ['overview', 'courses']],
    ['manager', ['overview', 'people', 'organisation', 'analytics']],
  ])('draws the rail of a person who is only %s', (role, expected) => {
    expect(keysOf(shellData(me([role]), OPTIONS))).toEqual(expected);
  });

  it.each<[Role, string[]]>([
    ['it_admin', ['connectors', 'mcp', 'outside-tools', 'sign-in', 'ai', 'ai-coach', 'audit']],
    ['admin', ['connectors', 'sign-in', 'ai-coach', 'audit']],
  ])('puts the settings pages %s may open under one rail item, as tabs', (role, expected) => {
    expect(settingsOf(me([role]))?.tabs?.map((tab) => tab.key)).toEqual(expected);
  });

  it('leads from the settings rail item to the first settings page the person may open', () => {
    expect(settingsOf(me([], { permissions: ['audit.read'] }))?.path).toBe(
      '/admin/settings/audit-log',
    );
  });

  it('passes the sign-out path through', () => {
    const data = shellData(me(['manager']), { ...OPTIONS, signOutPath: '/auth/sign-out' });
    expect(data.signOutPath).toBe('/auth/sign-out');
  });
});

describe('initialLayoutFrom', () => {
  const IPHONE =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const MAC =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  const NOTHING = { mobileHint: null, userAgent: null };

  it('uses the layout remembered from the last visit', () => {
    expect(initialLayoutFrom('phone', NOTHING)).toBe('phone');
  });

  it('draws the rail for a person whose last visit had the wide sidebar', () => {
    expect(initialLayoutFrom('full', NOTHING)).toBe('rail');
  });

  it('prefers the remembered layout to what the browser says', () => {
    expect(initialLayoutFrom('rail', { mobileHint: '?1', userAgent: IPHONE })).toBe('rail');
  });

  it('draws the phone layout for a phone on a first visit', () => {
    expect(initialLayoutFrom(undefined, { mobileHint: '?1', userAgent: null })).toBe('phone');
  });

  it('draws the phone layout for a phone whose browser sends no hint', () => {
    expect(initialLayoutFrom(undefined, { mobileHint: null, userAgent: IPHONE })).toBe('phone');
  });

  it('draws the rail for a desktop browser that sends no hint', () => {
    expect(initialLayoutFrom(undefined, { mobileHint: null, userAgent: MAC })).toBe('rail');
  });

  it('believes the hint over the browser name when both are sent', () => {
    expect(initialLayoutFrom(undefined, { mobileHint: '?0', userAgent: IPHONE })).toBe('rail');
  });

  it('draws the rail when nothing is known', () => {
    expect(initialLayoutFrom(undefined, NOTHING)).toBe('rail');
  });

  it('ignores a remembered value that is not a layout', () => {
    expect(initialLayoutFrom('<script>', NOTHING)).toBe('rail');
  });
});
