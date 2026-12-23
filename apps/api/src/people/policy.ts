import { permissionsOf, type Permission, type Role } from '@open-lms/contracts';
import { type PeoplePolicy } from '@open-lms/db';

const PROTECTED_ROLE: Role = 'it_admin';
const MANAGES_ROLES: Permission = 'roles.manage';

const within = (wanted: readonly Permission[], held: readonly Permission[]): boolean =>
  wanted.every((permission) => held.includes(permission));

// With today's roles this comes to: only an IT admin touches an IT admin or that role.
export function peoplePolicy(permission: Permission): PeoplePolicy {
  return {
    mayAct: (actorRoles) => permissionsOf(actorRoles).includes(permission),
    mayManage: (actorRoles, targetRoles) =>
      within(permissionsOf(targetRoles), permissionsOf(actorRoles)),
    mayAssign: (actorRoles, role) => within(permissionsOf([role]), permissionsOf(actorRoles)),
    canManageRoles: (roles) => permissionsOf(roles).includes(MANAGES_ROLES),
    protectedRole: PROTECTED_ROLE,
  };
}
