// @vitest-environment node
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, type Role } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { canOpen, hasAdminAccess, menuFor, sectionPathFor, type Access } from '../access';
import { ADMIN_MENU, entriesOf, entryByKey, type AdminMenuGroup } from '../menu';

const person = (...roles: Role[]): Access => ({
  roles: ROLES.filter((role) => roles.includes(role)),
  permissions: PERMISSIONS.filter((permission) =>
    roles.some((role) => ROLE_PERMISSIONS[role].includes(permission)),
  ),
});

const LEARNER: Access = { roles: [], permissions: [] };
const keys = (menu: AdminMenuGroup[]): string[] => entriesOf(menu).map((entry) => entry.key);
const PLATFORM_ONLY = ['mcp', 'outside-tools', 'ai'];
const ALL = [
  'overview',
  'people',
  'organisation',
  'courses',
  'analytics',
  'roles',
  'brand',
  'connectors',
  'mcp',
  'outside-tools',
  'sign-in',
  'ai',
  'ai-coach',
  'audit',
];

describe('the menu each role sees', () => {
  it('shows an IT admin every section', () => {
    expect(keys(menuFor(person('it_admin')))).toEqual(ALL);
  });

  it('shows an admin every section but the ones that set up the platform', () => {
    expect(keys(menuFor(person('admin')))).toEqual(
      ALL.filter((key) => !PLATFORM_ONLY.includes(key)),
    );
  });

  it('shows an author home and courses', () => {
    expect(keys(menuFor(person('author')))).toEqual(['overview', 'courses']);
  });

  it('shows a manager home, people, the organisation tree and analytics', () => {
    expect(keys(menuFor(person('manager')))).toEqual([
      'overview',
      'people',
      'organisation',
      'analytics',
    ]);
  });

  it('shows an auditor what a manager sees, and the audit log', () => {
    expect(keys(menuFor(person('auditor')))).toEqual([
      'overview',
      'people',
      'organisation',
      'analytics',
      'audit',
    ]);
  });

  it('shows a person with two roles what either one opens', () => {
    expect(keys(menuFor(person('author', 'manager')))).toEqual([
      'overview',
      'people',
      'organisation',
      'courses',
      'analytics',
    ]);
  });

  it('shows a person with no role nothing at all', () => {
    expect(menuFor(LEARNER)).toEqual([]);
  });

  it('leaves out a group that has no entry left', () => {
    const groups = menuFor(person('manager')).map((group) => group.key);
    expect(groups).toEqual(['administration']);
  });

  it('goes by permissions, not by role names', () => {
    const renamed: Access = { roles: ['it_admin'], permissions: ['audit.read'] };
    expect(keys(menuFor(renamed))).toEqual(['overview', 'audit']);
  });
});

describe('admin access', () => {
  it.each(ROLES)('is held by %s', (role) => {
    expect(hasAdminAccess(person(role))).toBe(true);
  });

  it('is not held by a person with no role', () => {
    expect(hasAdminAccess(LEARNER)).toBe(false);
  });

  it('is not held on a permission that opens no section', () => {
    expect(hasAdminAccess({ roles: [], permissions: ['enrolments.manage'] })).toBe(false);
  });
});

describe('opening a page', () => {
  it('asks for the platform permission to choose the AI provider, not the one on what AI may read', () => {
    const holding = (permission: 'context.manage' | 'platform.manage'): Access => ({
      roles: [],
      permissions: [permission],
    });
    expect(canOpen(holding('platform.manage'), entryByKey('ai'))).toBe(true);
    expect(canOpen(holding('context.manage'), entryByKey('ai'))).toBe(false);
  });

  it('is refused without the page permission', () => {
    expect(canOpen(person('manager'), entryByKey('roles'))).toBe(false);
  });

  it('is allowed with the page permission', () => {
    expect(canOpen(person('manager'), entryByKey('people'))).toBe(true);
  });

  it('refuses the overview to a person with no admin access', () => {
    expect(canOpen(LEARNER, entryByKey('overview'))).toBe(false);
  });

  it('allows the overview to anyone with some admin access', () => {
    expect(canOpen(person('author'), entryByKey('overview'))).toBe(true);
  });
});

describe('entries added by other modules', () => {
  const withModule: AdminMenuGroup[] = [
    ...ADMIN_MENU.filter((group) => group.key !== 'modules'),
    {
      key: 'modules',
      label: 'More',
      entries: [
        {
          key: 'branding',
          label: 'Branding',
          path: '/admin/branding',
          icon: 'palette',
          permission: 'platform.manage',
          summary: 'Logo and colours.',
        },
      ],
    },
  ];

  it('show for a person with the entry permission', () => {
    expect(keys(menuFor(person('it_admin'), withModule))).toContain('branding');
  });

  it('stay hidden without it', () => {
    expect(keys(menuFor(person('admin'), withModule))).not.toContain('branding');
  });

  it('can be found by key', () => {
    expect(entryByKey('branding', withModule).path).toBe('/admin/branding');
  });
});

describe('a manager over one unit only', () => {
  const unitManager: Access = {
    roles: [],
    permissions: [],
    unitRoles: [{ permissions: ['people.read', 'progress.read'] }],
  };

  it('has admin access, through their teams', () => {
    expect(hasAdminAccess(unitManager)).toBe(true);
  });

  it('sees the overview, their people, the organisation tree and analytics, and nothing else', () => {
    expect(keys(menuFor(unitManager))).toEqual(['overview', 'people', 'organisation', 'analytics']);
  });

  it('can open the people list, which the API limits to their teams', () => {
    expect(canOpen(unitManager, entryByKey('people'))).toBe(true);
  });

  it('can open analytics, where the API gives the figures of their teams', () => {
    expect(canOpen(unitManager, entryByKey('analytics'))).toBe(true);
  });

  it('gets no people from a unit role that does not let them see people', () => {
    const progressOnly: Access = {
      ...unitManager,
      unitRoles: [{ permissions: ['progress.read'] }],
    };
    expect(canOpen(progressOnly, entryByKey('people'))).toBe(false);
  });

  it('gets nothing from a unit role on an entry that does not ask for one', () => {
    const roles = { ...entryByKey('roles'), permission: 'people.read' as const };
    expect(canOpen(unitManager, roles)).toBe(false);
  });
});

describe('where the Settings address leads', () => {
  const only = (...permissions: Access['permissions'][number][]): Access => ({
    roles: [],
    permissions,
  });

  // Who types the address, and the first Settings page they may open (null: none).
  it.each<[string, Access, string | null]>([
    ['an IT admin', person('it_admin'), '/admin/settings/connectors'],
    ['an admin', person('admin'), '/admin/settings/connectors'],
    ['an auditor', person('auditor'), '/admin/settings/audit-log'],
    ['a manager', person('manager'), null],
    ['a creator', person('author'), null],
    ['a learner', LEARNER, null],
    ['someone who may only set up the platform', only('platform.manage'), '/admin/settings/mcp'],
    ['someone who may only manage roles', only('roles.manage'), '/admin/settings/sign-in'],
    ['someone who may only read the audit log', only('audit.read'), '/admin/settings/audit-log'],
  ])('%s', (_who, access, path) => {
    expect(sectionPathFor(access, 'settings')).toBe(path);
  });

  it('counts a role held over one unit for nothing', () => {
    const overUnit: Access = { ...LEARNER, unitRoles: [{ permissions: ['people.read'] }] };
    expect(sectionPathFor(overUnit, 'settings')).toBeNull();
  });
});
