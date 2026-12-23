import { ROLE_PERMISSIONS, ROLES, type Permission, type Role } from '@open-lms/contracts';

/**
 * The roles this person may tie to a group. The API's rule: a role that allows more than the
 * person may do themselves is not theirs to give.
 */
export const rolesToGive = (held: readonly Permission[]): Role[] =>
  ROLES.filter((role) => ROLE_PERMISSIONS[role].every((permission) => held.includes(permission)));
