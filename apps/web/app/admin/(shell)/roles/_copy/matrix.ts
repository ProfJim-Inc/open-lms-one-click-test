import { ROLE_PERMISSIONS, ROLES, type Permission, type Role } from '@open-lms/contracts';
import { ROLES_IN_ORDER } from '../../people/_copy/roles';

/** How much of a row a role may do: all of it, only look, or nothing. */
export type Level = 'all' | 'read' | 'none';

export interface MatrixRow {
  /** What the row is about, as a row heading. */
  label: string;
  /** The permissions the row stands for. Empty for learning, which needs no role. */
  permissions: readonly Permission[];
  /** Per role: how much of the row holding it across the organisation gives. */
  cells: Readonly<Record<Role, Level>>;
  /** True when every active person can do it. */
  everyone: boolean;
}

// The design's rows, named so that each cell is true. Every permission stands in exactly one; a test fails for one left out.
const GROUPS: readonly (readonly [label: string, permissions: readonly Permission[]])[] = [
  ['See progress', ['progress.read']],
  ['Assign courses', ['enrolments.manage']],
  ['Add courses', ['courses.manage']],
  [
    'People, teams and roles',
    ['people.read', 'people.manage', 'org.manage', 'roles.manage', 'context.manage'],
  ],
  ['Platform settings', ['platform.manage']],
  ['Audit log', ['audit.read']],
];

const onlyLooks = (permission: Permission): boolean => permission.endsWith('.read');

function levelOf(role: Role, permissions: readonly Permission[]): Level {
  const held = permissions.filter((permission) => ROLE_PERMISSIONS[role].includes(permission));
  if (held.length === permissions.length) {
    return 'all';
  }
  if (held.length === 0) {
    return 'none';
  }
  if (held.every(onlyLooks)) {
    return 'read';
  }
  // Neither a tick nor "Read" would be true: the row has to be split.
  throw new Error(`${role} may change only a part of: ${permissions.join(', ')}`);
}

function cellsOf(permissions: readonly Permission[]): Record<Role, Level> {
  const entries = ROLES.map((role) => [role, levelOf(role, permissions)]);
  return Object.fromEntries(entries) as Record<Role, Level>;
}

/** Learning, then the design's rows, each cell worked out from the contract's own table. */
export const MATRIX: readonly MatrixRow[] = [
  { label: 'Take courses', permissions: [], cells: cellsOf([]), everyone: true },
  ...GROUPS.map(([label, permissions]) => ({
    label,
    permissions,
    cells: cellsOf(permissions),
    everyone: false,
  })),
];

export const MATRIX_ROLES = ROLES_IN_ORDER;

export const YES = 'Yes';
export const NO = 'No';
export const READ = 'Read';
