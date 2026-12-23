import { z } from 'zod';

export const PERMISSIONS = [
  'people.read',
  'people.manage',
  'org.manage',
  'roles.manage',
  'courses.manage',
  'enrolments.manage',
  'progress.read',
  'context.manage',
  'audit.read',
  'platform.manage',
] as const;
export const Permission = z.enum(PERMISSIONS);
export type Permission = z.infer<typeof Permission>;

/** Every active person can learn without a role; these are the roles that add to that. */
export const ROLES = ['it_admin', 'admin', 'author', 'manager', 'auditor'] as const;
export const Role = z.enum(ROLES);
export type Role = z.infer<typeof Role>;

const PLATFORM: Permission = 'platform.manage';
const PEOPLE_READ = 'people.read' satisfies Permission;
const PROGRESS_READ = 'progress.read' satisfies Permission;
const AUDIT_READ = 'audit.read' satisfies Permission;

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  it_admin: PERMISSIONS,
  admin: PERMISSIONS.filter((permission) => permission !== PLATFORM),
  author: ['courses.manage'],
  manager: [PEOPLE_READ, PROGRESS_READ],
  // Reads and changes nothing: only permissions no route that writes asks for may go here.
  auditor: [PEOPLE_READ, PROGRESS_READ, AUDIT_READ],
};

// A Map, so a stored role name such as "constructor" finds nothing instead of a prototype member.
const BY_ROLE = new Map<string, readonly Permission[]>(Object.entries(ROLE_PERMISSIONS));

/** The permissions a set of role names adds up to. Names outside the list give nothing. */
export function permissionsOf(roles: readonly string[]): Permission[] {
  const granted = new Set(roles.flatMap((role) => BY_ROLE.get(role) ?? []));
  return PERMISSIONS.filter((permission) => granted.has(permission));
}

/**
 * Roles that count only after a one-time code, while an install asks admins for one. An auditor
 * changes nothing, but reads everyone's names, progress and the whole audit log.
 */
const CODE_ROLES: ReadonlySet<string> = new Set<Role>(['admin', 'it_admin', 'auditor']);
export const needsCode = (role: string): boolean => CODE_ROLES.has(role);

/**
 * Roles a person can hold over one unit and everything below it. Only `manager`: `it_admin` is
 * about the whole install, `admin` would need every change route to know about units, what an
 * `author` makes does not belong to a unit, and neither does the audit log an `auditor` reads.
 */
export const UNIT_ROLES = ['manager'] as const satisfies readonly Role[];
export const UnitRole = z.enum(UNIT_ROLES);
export type UnitRole = z.infer<typeof UnitRole>;

/**
 * Permissions that mean something over one unit: seeing its people, and how they are doing.
 * A role held over a unit gives these at most, and never anything across the organisation.
 */
export const UNIT_PERMISSIONS = [PEOPLE_READ, PROGRESS_READ] as const;
export const UnitPermission = z.enum(UNIT_PERMISSIONS);
export type UnitPermission = z.infer<typeof UnitPermission>;

const UNIT_ROLE_NAMES: ReadonlySet<string> = new Set(UNIT_ROLES);

/** What a role gives when it is held over one unit. Nothing unless it is in `UNIT_ROLES`. */
export function unitPermissionsOf(role: string): UnitPermission[] {
  const granted = UNIT_ROLE_NAMES.has(role) ? (BY_ROLE.get(role) ?? []) : [];
  return UNIT_PERMISSIONS.filter((permission) => granted.includes(permission));
}
