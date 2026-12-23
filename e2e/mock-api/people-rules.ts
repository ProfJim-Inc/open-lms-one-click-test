// The people API's rules, in the order the real one checks them (packages/db/src/people and
// apps/api/src/people/policy.ts). Typed against the contracts, so a changed shape fails type-check.
import type {
  PEOPLE_LIMITS as ContractLimits,
  PERMISSIONS as ContractPermissions,
  ROLES as ContractRoles,
  Permission,
  Person,
  PersonStatus,
  Role,
} from '@open-lms/contracts';

export const ROLES = [
  'it_admin',
  'admin',
  'author',
  'manager',
  'auditor',
] as const satisfies typeof ContractRoles;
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
] as const satisfies typeof ContractPermissions;
export const LIMITS = {
  displayName: 200,
  email: 254,
  search: 100,
  pageSize: 100,
  defaultPageSize: 50,
  cursor: 2048,
} as const satisfies typeof ContractLimits;

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  it_admin: PERMISSIONS,
  admin: PERMISSIONS.filter((permission) => permission !== 'platform.manage'),
  author: ['courses.manage'],
  manager: ['people.read', 'progress.read'],
  auditor: ['people.read', 'progress.read', 'audit.read'],
};
/** The source of a role an admin gave by hand: the only kind these routes ever remove. */
export const BY_HAND = 'manual';
const PROTECTED_ROLE: Role = 'it_admin';
const MANAGES_ROLES: Permission = 'roles.manage';

const isRole = (name: string): name is Role => (ROLES as readonly string[]).includes(name);
const roleNames = (person: Person): string[] => person.roles.map((held) => held.role);

export function permissionsOf(roles: readonly string[]): Permission[] {
  const granted = new Set(roles.flatMap((role) => (isRole(role) ? ROLE_PERMISSIONS[role] : [])));
  return PERMISSIONS.filter((permission) => granted.has(permission));
}

const within = (wanted: readonly Permission[], held: readonly Permission[]): boolean =>
  wanted.every((permission) => held.includes(permission));

/** True when the person may do something the caller may not: the caller changes nothing of theirs. */
export const mayDoMore = (person: Person, callerPermissions: readonly string[]): boolean =>
  !permissionsOf(roleNames(person)).every((permission) => callerPermissions.includes(permission));

export type Refusal =
  | 'not_found'
  | 'not_allowed'
  | 'above_actor'
  | 'role_above_actor'
  | 'deactivated'
  | 'self'
  | 'own_admin_role'
  | 'last_holder'
  | 'email_taken'
  | 'email_fixed';
export type Outcome = { ok: true; person: Person } | { ok: false; refused: Refusal };
const refused = (reason: Refusal): Outcome => ({ ok: false, refused: reason });

export interface Position {
  sortName: string;
  id: string;
}
export interface PeopleFilter {
  q?: string;
  status?: PersonStatus;
  role?: string;
  limit: number;
  after?: Position;
}

export const sortNameOf = (person: Pick<Person, 'email' | 'displayName'>): string =>
  (person.displayName ?? person.email).toLowerCase();
export function order(a: Position, b: Position): number {
  if (a.sortName !== b.sortName) {
    return a.sortName < b.sortName ? -1 : 1;
  }
  return a.id.localeCompare(b.id);
}
const positionOf = (person: Person): Position => ({ sortName: sortNameOf(person), id: person.id });

export const encodeCursor = ({ sortName, id }: Position): string =>
  Buffer.from(JSON.stringify([sortName, id])).toString('base64url');

export function found(
  person: Pick<Person, 'email' | 'displayName'>,
  q: string | undefined,
): boolean {
  const term = q?.toLowerCase();
  return (
    term === undefined ||
    person.email.toLowerCase().includes(term) ||
    (person.displayName ?? '').toLowerCase().includes(term)
  );
}

const isAfter = (person: Person, after: Position | undefined): boolean =>
  after === undefined || order(positionOf(person), after) > 0;

/** In the role filter: the people nobody gave a role (see `NO_ROLE` in the contracts). */
export const NO_ROLE = 'none';

function holdsAsked(person: Person, role: string | undefined): boolean {
  if (role === NO_ROLE) {
    return person.roles.length === 0;
  }
  return role === undefined || roleNames(person).includes(role);
}

function matches(person: Person, filter: PeopleFilter): boolean {
  const status = filter.status === undefined || person.status === filter.status;
  const role = holdsAsked(person, filter.role);
  return found(person, filter.q) && status && role && isAfter(person, filter.after);
}

interface Found {
  items: Person[];
  nextCursor: string | null;
}

export function listPeople(people: readonly Person[], filter: PeopleFilter): Found {
  const rows = people
    .filter((person) => matches(person, filter))
    .sort((a, b) => order(positionOf(a), positionOf(b)));
  const items = rows.slice(0, filter.limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: last && rows.length > filter.limit ? encodeCursor(positionOf(last)) : null,
  };
}

export interface Scene {
  people: Person[];
  actorId: string;
  /** The permission the route asks for; the caller is checked again inside the change. */
  permission: Permission;
  now: string;
}

type Step = (scene: Scene, me: Person, target: Person) => Refusal | undefined;

const mayAct = (me: Person | undefined, permission: Permission): me is Person =>
  me !== undefined &&
  me.status !== 'deactivated' &&
  permissionsOf(roleNames(me)).includes(permission);

export function change(scene: Scene, targetId: string, step: Step): Outcome {
  const me = scene.people.find((person) => person.id === scene.actorId);
  if (!mayAct(me, scene.permission)) {
    return refused('not_allowed');
  }
  const target = scene.people.find((person) => person.id === targetId);
  if (!target) {
    return refused('not_found');
  }
  if (mayDoMore(target, permissionsOf(roleNames(me)))) {
    return refused('above_actor');
  }
  const refusal = step(scene, me, target);
  return refusal ? refused(refusal) : { ok: true, person: structuredClone(target) };
}

// Active means signed in and not deactivated, as the first-admin setup counts it.
function isLastActiveHolder(people: readonly Person[], target: Person, role: string): boolean {
  const active = (person: Person): boolean => person.hasSignedIn && person.status !== 'deactivated';
  if (!active(target) || !roleNames(target).includes(role)) {
    return false;
  }
  return !people.some(
    (person) => person.id !== target.id && active(person) && roleNames(person).includes(role),
  );
}

export function createPerson(
  scene: Scene,
  given: { email: string; displayName: string | null },
): Outcome {
  const me = scene.people.find((person) => person.id === scene.actorId);
  if (!mayAct(me, scene.permission)) {
    return refused('not_allowed');
  }
  if (scene.people.some((person) => person.email === given.email)) {
    return refused('email_taken');
  }
  const added: Person = {
    id: `33333333-3333-4333-8333-${String(scene.people.length).padStart(12, '0')}`,
    email: given.email,
    displayName: given.displayName,
    status: 'invited',
    hasSignedIn: false,
    source: BY_HAND,
    roles: [],
    createdAt: scene.now,
    updatedAt: scene.now,
    deactivatedAt: null,
    invite: null,
  };
  scene.people.push(added);
  return { ok: true, person: structuredClone(added) };
}

function emailRefusal(
  people: readonly Person[],
  target: Person,
  email: string | undefined,
): Refusal | undefined {
  if (email === undefined) {
    return undefined;
  }
  if (target.hasSignedIn) {
    return 'email_fixed';
  }
  return people.some((person) => person.email === email) ? 'email_taken' : undefined;
}

export function updatePerson(
  scene: Scene,
  id: string,
  given: { email?: string; displayName?: string },
): Outcome {
  return change(scene, id, ({ people, now }, _me, target) => {
    const email = given.email === target.email ? undefined : given.email;
    const refused = emailRefusal(people, target, email);
    if (refused) {
      return refused;
    }
    const name = given.displayName ?? target.displayName;
    if (email !== undefined || name !== target.displayName) {
      // A link went to the old address: it stops, and the invite can be sent again.
      const invite =
        email !== undefined && target.invite ? { ...target.invite, expiresAt: now } : target.invite;
      Object.assign(target, {
        email: email ?? target.email,
        displayName: name,
        updatedAt: now,
        invite,
      });
    }
    return undefined;
  });
}

export function deactivatePerson(scene: Scene, id: string): Outcome {
  return change(scene, id, ({ people, now }, me, target) => {
    if (target.id === me.id) {
      return 'self';
    }
    if (target.status === 'deactivated') {
      return undefined;
    }
    if (isLastActiveHolder(people, target, PROTECTED_ROLE)) {
      return 'last_holder';
    }
    // The invite ends with the account, so reactivating brings no old link back.
    Object.assign(target, {
      status: 'deactivated',
      deactivatedAt: now,
      updatedAt: now,
      invite: null,
    });
    return undefined;
  });
}

export function reactivatePerson(scene: Scene, id: string): Outcome {
  return change(scene, id, ({ now }, _me, target) => {
    if (target.status === 'deactivated') {
      const status: PersonStatus = target.hasSignedIn ? 'active' : 'invited';
      Object.assign(target, { status, deactivatedAt: null, updatedAt: now });
    }
    return undefined;
  });
}

const mayAssign = (me: Person, role: Role): boolean =>
  within(permissionsOf([role]), permissionsOf(roleNames(me)));

export function giveRole(scene: Scene, id: string, role: Role): Outcome {
  return change(scene, id, (_scene, me, target) => {
    if (!mayAssign(me, role)) {
      return 'role_above_actor';
    }
    if (target.status === 'deactivated') {
      return 'deactivated';
    }
    const held = target.roles.find((entry) => entry.role === role);
    if (!held) {
      target.roles.push({ role, sources: [BY_HAND] });
      target.roles.sort((a, b) => a.role.localeCompare(b.role));
    } else if (!held.sources.includes(BY_HAND)) {
      held.sources = [...held.sources, BY_HAND].sort();
    }
    return undefined;
  });
}

// Asked only when the person would stop holding the role, not when another source still gives it.
function losingIt(scene: Scene, me: Person, target: Person, role: Role): Refusal | undefined {
  const left = roleNames(target).filter((name) => name !== role);
  if (target.id === me.id && !permissionsOf(left).includes(MANAGES_ROLES)) {
    return 'own_admin_role';
  }
  const last = role === PROTECTED_ROLE && isLastActiveHolder(scene.people, target, role);
  return last ? 'last_holder' : undefined;
}

export function removeRole(scene: Scene, id: string, role: Role): Outcome {
  return change(scene, id, (inner, me, target) => {
    if (!mayAssign(me, role)) {
      return 'role_above_actor';
    }
    const held = target.roles.find((entry) => entry.role === role);
    if (!held?.sources.includes(BY_HAND)) {
      return undefined;
    }
    const refusal = held.sources.length === 1 ? losingIt(inner, me, target, role) : undefined;
    if (refusal) {
      return refusal;
    }
    held.sources = held.sources.filter((source) => source !== BY_HAND);
    target.roles = target.roles.filter((entry) => entry.sources.length > 0);
    return undefined;
  });
}
