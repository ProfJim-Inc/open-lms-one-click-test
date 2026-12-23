import type { OrgUnit, OrgUnitKind } from '@open-lms/contracts';

/** A change to the tree, as the screens ask for it. */
export type UnitAction =
  | { kind: 'create'; name: string; unitKind: OrgUnitKind; parentId: string | null }
  | { kind: 'rename'; id: string; name: string }
  | { kind: 'move'; id: string; parentId: string | null }
  | { kind: 'delete'; id: string };

/** Why a change was not made, in the API's order of checks where it can be told. */
export type UnitReason =
  | 'synced'
  | 'inside_itself'
  | 'division_under_team'
  | 'name_taken'
  | 'in_use'
  /** The unit it was to go under is gone. */
  | 'parent_gone'
  | 'permission_lost'
  /** The change would take the tree past the number of levels it can have. */
  | 'too_deep'
  /** The API said no and nothing readable says why: the tree may be busy. */
  | 'conflict';

/** What still hangs on a unit that could not be deleted. */
export interface InUse {
  units: number;
  people: number;
  /** The counts of these are only in the API's words, which never reach the page. */
  roles: boolean;
  /** A course is assigned to it. */
  rules: boolean;
  /** A learning path is assigned to it. */
  paths: boolean;
  /** A sign-in group gives a role over it. */
  mappings: boolean;
  /** The API named something this page does not know. */
  other: boolean;
}

export interface Refusal {
  reason: UnitReason;
  inUse?: InUse;
}

export const ORGANISATION_PATH = '/admin/organisation';
/** The source of a unit, a place or a role that a person gave, not a sync. */
export const BY_HAND = 'manual';

const isInside = (unit: OrgUnit, target: OrgUnit): boolean =>
  target.id === unit.id || target.path.some((step) => step.id === unit.id);

function placementRefusal(kind: OrgUnitKind, parent: OrgUnit | null): UnitReason | null {
  return kind === 'division' && parent?.kind === 'team' ? 'division_under_team' : null;
}

/**
 * What can be told before a change is sent, from the unit and the unit it goes under.
 * `target` is the new parent for a move or an add, and null for the top.
 */
export function whyNot(
  action: UnitAction,
  unit: OrgUnit | null,
  target: OrgUnit | null,
): UnitReason | null {
  if (action.kind === 'create') {
    return placementRefusal(action.unitKind, target);
  }
  if (unit === null) {
    return null;
  }
  if (unit.source !== BY_HAND) {
    return 'synced';
  }
  if (action.kind !== 'move' || target === null) {
    return null;
  }
  return isInside(unit, target) ? 'inside_itself' : placementRefusal(unit.kind, target);
}

const IN_USE_PATHS: ReadonlySet<string> = new Set([
  'children',
  'members',
  'roles',
  'rules',
  'paths',
  'mappings',
]);
const TOO_DEEP_PATH = 'depth';

function inUseOf(paths: readonly string[], unit: OrgUnit | null): InUse {
  return {
    units: paths.includes('children') ? (unit?.childCount ?? 0) : 0,
    people: paths.includes('members') ? (unit?.memberCount ?? 0) : 0,
    roles: paths.includes('roles'),
    rules: paths.includes('rules'),
    paths: paths.includes('paths'),
    mappings: paths.includes('mappings'),
    other: paths.some((path) => !IN_USE_PATHS.has(path)),
  };
}

/**
 * Why a 409 came back. `unit` and `target` are read again after it, so a change someone else
 * made in between is seen; `paths` are the details the API named.
 */
export function whyConflict(
  action: UnitAction,
  paths: readonly string[],
  unit: OrgUnit | null,
  target: OrgUnit | null,
): Refusal {
  const seen = whyNot(action, unit, target);
  if (seen !== null) {
    return { reason: seen };
  }
  if (paths.includes('body.name')) {
    return { reason: 'name_taken' };
  }
  // A tree that is only busy names nothing, so whatever is named here is in the way.
  if (action.kind === 'delete' && paths.length > 0) {
    return { reason: 'in_use', inUse: inUseOf(paths, unit) };
  }
  return { reason: paths.includes(TOO_DEEP_PATH) ? 'too_deep' : 'conflict' };
}
