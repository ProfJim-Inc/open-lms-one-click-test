import type { Permission, Role } from '@open-lms/contracts';
import {
  ADMIN_MENU,
  entriesOf,
  type AdminMenuEntry,
  type AdminMenuGroup,
  type AdminSectionKey,
} from './menu';

/** What access is decided from: the lists `/me` returns. */
export interface Access {
  roles: readonly Role[];
  permissions: readonly Permission[];
  /** What each role held over one unit gives there. Never counted across the organisation. */
  unitRoles?: readonly { permissions: readonly Permission[] }[];
}

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  it_admin: 'IT admin',
  admin: 'Admin',
  author: 'Creator',
  manager: 'Manager',
  auditor: 'Auditor',
};

const holds = (access: Access, permission: Permission): boolean =>
  access.permissions.includes(permission);

// Only an entry that says so looks at unit roles: elsewhere a unit role gives nothing.
const holdsOverUnit = (access: Access, permission: Permission): boolean =>
  (access.unitRoles ?? []).some((held) => held.permissions.includes(permission));

function holdsFor(access: Access, entry: AdminMenuEntry & { permission: Permission }): boolean {
  return (
    holds(access, entry.permission) ||
    (entry.over === 'unit' && holdsOverUnit(access, entry.permission))
  );
}

/** True when at least one section of the admin area is open to this person. */
export function hasAdminAccess(
  access: Access,
  menu: readonly AdminMenuGroup[] = ADMIN_MENU,
): boolean {
  return entriesOf(menu).some(
    (entry) =>
      entry.permission !== null && holdsFor(access, { ...entry, permission: entry.permission }),
  );
}

/** Whether this person may open an entry's page. Only permissions decide. */
export function canOpen(
  access: Access,
  entry: AdminMenuEntry,
  menu: readonly AdminMenuGroup[] = ADMIN_MENU,
): boolean {
  return entry.permission === null
    ? hasAdminAccess(access, menu)
    : holdsFor(access, { ...entry, permission: entry.permission });
}

/** The menu this person sees: the entries they may open. */
export function menuFor(
  access: Access,
  menu: readonly AdminMenuGroup[] = ADMIN_MENU,
): AdminMenuGroup[] {
  return menu
    .map((group) => ({
      ...group,
      entries: group.entries.filter((entry) => canOpen(access, entry, menu)),
    }))
    .filter((group) => group.entries.length > 0);
}

/**
 * Where a section starts for this person: the first of its pages in their menu, which is where
 * the rail's item for the section links. Null when they may open none of them.
 */
export function sectionPathFor(
  access: Access,
  section: AdminSectionKey,
  menu: readonly AdminMenuGroup[] = ADMIN_MENU,
): string | null {
  const first = entriesOf(menuFor(access, menu)).find((entry) => entry.section === section);
  return first?.path ?? null;
}
