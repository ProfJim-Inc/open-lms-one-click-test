import { permissionsOf, type Permission, type Person, type Role } from '@open-lms/contracts';
import { BY_HAND } from '../_copy/roles';

/** The signed-in person, as far as these rules care: who they are and what `/me` says they may do. */
export interface Viewer {
  id: string;
  permissions: readonly Permission[];
}

export interface PersonEdit {
  displayName?: string;
  email?: string;
}

export type PersonAction =
  | { kind: 'edit'; changes: PersonEdit }
  | { kind: 'deactivate' }
  | { kind: 'reactivate' }
  | { kind: 'give_role'; role: Role }
  | { kind: 'remove_role'; role: Role };

export type Reason =
  | 'permission_lost'
  | 'above_you'
  | 'yourself'
  | 'role_above_you'
  | 'own_admin_role'
  | 'not_allowed'
  | 'last_it_admin'
  | 'email_taken'
  | 'email_fixed'
  | 'deactivated'
  | 'conflict';

const MANAGE_PEOPLE: Permission = 'people.manage';
const MANAGE_ROLES: Permission = 'roles.manage';
const NEEDS: Readonly<Record<PersonAction['kind'], Permission>> = {
  edit: MANAGE_PEOPLE,
  deactivate: MANAGE_PEOPLE,
  reactivate: MANAGE_PEOPLE,
  give_role: MANAGE_ROLES,
  remove_role: MANAGE_ROLES,
};

const holds = (viewer: Viewer, wanted: readonly Permission[]): boolean =>
  wanted.every((permission) => viewer.permissions.includes(permission));
const roleNames = (person: Person): string[] => person.roles.map((role) => role.role);
const mayDoMore = (viewer: Viewer, person: Person): boolean =>
  !holds(viewer, permissionsOf(roleNames(person)));
const isRoleAction = (action: PersonAction): action is Extract<PersonAction, { role: Role }> =>
  action.kind === 'give_role' || action.kind === 'remove_role';

/**
 * The API answers every "you may not" with one code. The reason is worked out here, from a fresh
 * read of the viewer and the person, in the order the API checks. When nothing explains it the
 * answer is the plain "not allowed": never a guess.
 */
export function whyForbidden(action: PersonAction, viewer: Viewer, target: Person): Reason {
  if (!holds(viewer, [NEEDS[action.kind]])) {
    return 'permission_lost';
  }
  if (mayDoMore(viewer, target)) {
    return 'above_you';
  }
  if (action.kind === 'deactivate' && target.id === viewer.id) {
    return 'yourself';
  }
  if (isRoleAction(action) && !holds(viewer, permissionsOf([action.role]))) {
    return 'role_above_you';
  }
  return action.kind === 'remove_role' && target.id === viewer.id
    ? 'own_admin_role'
    : 'not_allowed';
}

/** A deactivated person is given nothing new; what they hold can still be taken away. */
export const cannotBeGiven = (person: Pick<Person, 'status'>): boolean =>
  person.status === 'deactivated';

/** The same for "the data does not allow it" (409). */
export function whyConflict(action: PersonAction, target: Person): Reason {
  if (action.kind === 'deactivate' || action.kind === 'remove_role') {
    return 'last_it_admin';
  }
  if (action.kind === 'give_role' && cannotBeGiven(target)) {
    return 'deactivated';
  }
  if (action.kind === 'edit' && action.changes.email !== undefined) {
    return target.hasSignedIn ? 'email_fixed' : 'email_taken';
  }
  return 'conflict';
}

export interface Abilities {
  canEdit: boolean;
  canSetStatus: boolean;
  canManageRoles: boolean;
  deactivateBlocked: 'yourself' | null;
  /** Set when the viewer could change people but not this one. */
  locked: 'above_you' | null;
}

/**
 * What to offer before any click. It only hides what is certain to be refused; the API still
 * decides, and every action handles being refused.
 */
export function abilitiesFor(viewer: Viewer, target: Person): Abilities {
  const people = holds(viewer, [MANAGE_PEOPLE]);
  const roles = holds(viewer, [MANAGE_ROLES]);
  const locked = (people || roles) && mayDoMore(viewer, target);
  return {
    canEdit: people && !locked,
    canSetStatus: people && !locked,
    canManageRoles: roles && !locked,
    deactivateBlocked: people && !locked && target.id === viewer.id ? 'yourself' : null,
    locked: locked ? 'above_you' : null,
  };
}

/** Still to sign in for the first time: the only people an invite goes to. */
export const isWaiting = (person: Pick<Person, 'status' | 'hasSignedIn'>): boolean =>
  person.status === 'invited' && !person.hasSignedIn;

/**
 * Whether to offer sending a person's invite, sending it again or cancelling it. One answer for
 * their row in the list and for their own page, so neither offers what the API refuses the other.
 */
export const canChangeInvite = (viewer: Viewer, target: Person): boolean =>
  isWaiting(target) && abilitiesFor(viewer, target).canSetStatus;

export type RoleBlock = 'role_above_you' | 'not_by_hand' | 'own_last_manager' | 'deactivated';

const sourcesOf = (person: Person, role: string): readonly string[] =>
  person.roles.find((held) => held.role === role)?.sources ?? [];

/** True when taking the role given by hand away would leave the viewer unable to manage roles. */
function isOwnLastManagerRole(viewer: Viewer, target: Person, role: Role): boolean {
  const staysHeld = sourcesOf(target, role).some((source) => source !== BY_HAND);
  const left = roleNames(target).filter((name) => name !== role || staysHeld);
  return target.id === viewer.id && !permissionsOf(left).includes(MANAGE_ROLES);
}

/**
 * Why one role's switch, or its Remove, is off for this viewer and person; null when it can be
 * used. In the order the API checks; the last IT admin is left to the API, which alone can count.
 */
export function roleBlocked(viewer: Viewer, target: Person, role: Role): RoleBlock | null {
  if (!holds(viewer, permissionsOf([role]))) {
    return 'role_above_you';
  }
  const sources = sourcesOf(target, role);
  if (sources.length === 0) {
    return cannotBeGiven(target) ? 'deactivated' : null;
  }
  if (!sources.includes(BY_HAND)) {
    return 'not_by_hand';
  }
  return isOwnLastManagerRole(viewer, target, role) ? 'own_last_manager' : null;
}

interface Visible {
  displayName: string | null;
  email: string;
  status: Person['status'];
  hasSignedIn: boolean;
  roles: Record<string, string[]>;
}

const visible = (person: Person): Visible => ({
  displayName: person.displayName,
  email: person.email,
  status: person.status,
  hasSignedIn: person.hasSignedIn,
  roles: Object.fromEntries(person.roles.map(({ role, sources }) => [role, [...sources].sort()])),
});

function withRole(
  roles: Record<string, string[]>,
  role: Role,
  held: boolean,
): Record<string, string[]> {
  const others = (roles[role] ?? []).filter((source) => source !== BY_HAND);
  const sources = held ? [...others, BY_HAND].sort() : others;
  const rest = Object.entries(roles).filter(([name]) => name !== role);
  return Object.fromEntries(sources.length > 0 ? [...rest, [role, sources]] : rest);
}

function expected(shown: Visible, action: PersonAction): Visible {
  switch (action.kind) {
    case 'edit':
      return {
        ...shown,
        displayName: action.changes.displayName?.trim() ?? shown.displayName,
        email: action.changes.email?.trim().toLowerCase() ?? shown.email,
      };
    case 'deactivate':
      return { ...shown, status: 'deactivated' };
    case 'reactivate':
      return { ...shown, status: shown.hasSignedIn ? 'active' : 'invited' };
    default:
      return { ...shown, roles: withRole(shown.roles, action.role, action.kind === 'give_role') };
  }
}

const sorted = (state: Visible): string =>
  JSON.stringify({ ...state, roles: Object.entries(state.roles).sort() });

/**
 * True when the fresh person is not what the page showed plus the viewer's own change (pass null
 * for a change that was refused): someone else changed them meanwhile.
 */
export function changedBehindYou(
  shown: Person,
  action: PersonAction | null,
  fresh: Person,
): boolean {
  const before = visible(shown);
  return sorted(action ? expected(before, action) : before) !== sorted(visible(fresh));
}
