import {
  permissionsOf,
  type Permission,
  type Person,
  type Role,
  type UnitRoleHolder,
} from '@open-lms/contracts';
import { BY_HAND } from '../../people/_copy/roles';
import {
  abilitiesFor,
  cannotBeGiven,
  roleBlocked,
  type RoleBlock,
  type Viewer,
} from '../../people/_person/rules';

/** Why a role cannot be removed from, or given to, one person, before anything is sent. */
export type HolderBlock = 'no_permission' | 'above_you' | 'already_held' | RoleBlock;

const MANAGE_ROLES: Permission = 'roles.manage';
const MANAGER: Role = 'manager';

function personBlock(viewer: Viewer, person: Person): HolderBlock | null {
  const abilities = abilitiesFor(viewer, person);
  if (abilities.canManageRoles) {
    return null;
  }
  return abilities.locked ?? 'no_permission';
}

/**
 * Why Remove is not offered for this holder, in the order the API checks; null when it is. The
 * API still decides: this only hides what is certain to be refused.
 */
export function removeBlocked(viewer: Viewer, person: Person, role: Role): HolderBlock | null {
  return personBlock(viewer, person) ?? roleBlocked(viewer, person, role);
}

/** Why the viewer cannot give this role to anyone; null when they can. */
export function giveBlocked(viewer: Viewer, role: Role): HolderBlock | null {
  if (!viewer.permissions.includes(MANAGE_ROLES)) {
    return 'no_permission';
  }
  const allowed = permissionsOf([role]).every((permission) =>
    viewer.permissions.includes(permission),
  );
  return allowed ? null : 'role_above_you';
}

// Asked last: whoever may not change the person, or is deactivated, is told that first.
function personGiveBlock(viewer: Viewer, person: Person, heldByHand: boolean): HolderBlock | null {
  const block = personBlock(viewer, person);
  if (block) {
    return block;
  }
  if (cannotBeGiven(person)) {
    return 'deactivated';
  }
  return heldByHand ? 'already_held' : null;
}

/** Why the role cannot be given to this one person; null when it can. */
export function giveBlockedFor(viewer: Viewer, person: Person, role: Role): HolderBlock | null {
  const byHand = person.roles.some((held) => held.role === role && held.sources.includes(BY_HAND));
  return giveBlocked(viewer, role) ?? personGiveBlock(viewer, person, byHand);
}

/** Why this person cannot be made a manager of the unit these people manage; null when they can. */
export function giveManagerBlocked(
  viewer: Viewer,
  person: Person,
  managers: readonly UnitRoleHolder[],
): HolderBlock | null {
  const byHand = managers.some(
    (holder) =>
      holder.id === person.id &&
      holder.roles.some((grant) => grant.role === MANAGER && grant.source === BY_HAND),
  );
  return personGiveBlock(viewer, person, byHand);
}
