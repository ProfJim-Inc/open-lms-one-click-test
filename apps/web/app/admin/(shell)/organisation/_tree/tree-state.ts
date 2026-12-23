import type { OrgUnit } from '@open-lms/contracts';
import { withInOrder } from './unit-order';

/** The key of the group at the top: for a unit manager, the units they hold, whose parents they cannot see. */
export const TOP = 'top';

export type GroupStatus = 'idle' | 'loading' | 'loaded' | 'failed';

/** The units under one unit (or at the top), as far as they have been loaded. */
export interface Group {
  status: GroupStatus;
  /** In the API's order, from the pages loaded so far. */
  ids: readonly string[];
  /** Shown though no loaded page holds them yet: a unit opened from a link, or just added. */
  pinned: readonly string[];
  /** The cursor of the next page, or null when there is none. */
  next: string | null;
}

export interface TreeState {
  units: Readonly<Record<string, OrgUnit>>;
  groups: Readonly<Record<string, Group>>;
  /** The group each unit is drawn in. */
  placedIn: Readonly<Record<string, string>>;
  expanded: readonly string[];
  /** The key of the row that holds the tree's one tab stop. */
  focused: string | null;
  /** Counts the changes made on this page, so an answer read before one can be told apart. */
  edits: number;
}

export type TreeAction =
  | { type: 'loading'; group: string }
  | { type: 'loaded'; group: string; units: readonly OrgUnit[]; next: string | null; more: boolean }
  | { type: 'failed'; group: string }
  | { type: 'pin'; group: string; unit: OrgUnit }
  | { type: 'expand'; id: string }
  | { type: 'collapse'; id: string }
  | { type: 'focus'; key: string }
  | { type: 'saved'; unit: OrgUnit }
  | { type: 'added'; unit: OrgUnit }
  | { type: 'moved'; unit: OrgUnit; from: string }
  | { type: 'deleted'; id: string };

const IDLE: Group = { status: 'idle', ids: [], pinned: [], next: null };

export const emptyTree = (): TreeState => ({
  units: {},
  groups: {},
  placedIn: {},
  expanded: [],
  focused: null,
  edits: 0,
});

export const groupOf = (state: TreeState, key: string): Group => state.groups[key] ?? IDLE;

/** The units drawn in a group: the loaded ones, then the pinned ones. */
export const itemsOf = (state: TreeState, key: string): string[] => {
  const group = groupOf(state, key);
  return [...group.ids, ...group.pinned];
};

/** The group a unit of this parent belongs in, for a person who sees the whole tree. */
export const groupKeyOf = (unit: OrgUnit): string => unit.parentId ?? TOP;

const without = (list: readonly string[], id: string): string[] =>
  list.filter((item) => item !== id);
const unique = (list: readonly string[]): string[] => [...new Set(list)];

function withGroup(state: TreeState, key: string, change: Partial<Group>): TreeState {
  return { ...state, groups: { ...state.groups, [key]: { ...groupOf(state, key), ...change } } };
}

function withoutUnit(state: TreeState, id: string, from: string): TreeState {
  const { ids, pinned } = groupOf(state, from);
  return ids.includes(id) || pinned.includes(id)
    ? withGroup(state, from, { ids: without(ids, id), pinned: without(pinned, id) })
    : state;
}

/** Holds units as drawn in `group`, and in no other: someone else may have moved them there. */
function withUnits(before: TreeState, units: readonly OrgUnit[], group: string): TreeState {
  const state = units.reduce((now, { id }) => {
    const from = now.placedIn[id];
    return from === undefined || from === group ? now : withoutUnit(now, id, from);
  }, before);
  const placed = Object.fromEntries(units.map((unit) => [unit.id, group]));
  const byId = Object.fromEntries(units.map((unit) => [unit.id, unit]));
  return {
    ...state,
    units: { ...state.units, ...byId },
    placedIn: { ...state.placedIn, ...placed },
  };
}

function counted(state: TreeState, id: string | undefined, by: number): TreeState {
  const unit = id === undefined ? undefined : state.units[id];
  if (!unit) {
    return state;
  }
  const childCount = Math.max(0, unit.childCount + by);
  return { ...state, units: { ...state.units, [unit.id]: { ...unit, childCount } } };
}

function loaded(state: TreeState, action: Extract<TreeAction, { type: 'loaded' }>): TreeState {
  const ids = action.units.map((unit) => unit.id);
  const before = action.more ? groupOf(state, action.group).ids : [];
  const all = unique([...before, ...ids]);
  const pinned = groupOf(state, action.group).pinned.filter((id) => !all.includes(id));
  const placed = followPath(state, action.units[0]?.path ?? []);
  const next = withUnits(placed, action.units, action.group);
  return withGroup(next, action.group, { status: 'loaded', ids: all, pinned, next: action.next });
}

function pin(state: TreeState, key: string, unit: OrgUnit): TreeState {
  const shown = itemsOf(state, key).includes(unit.id);
  const next = withUnits(state, [unit], key);
  return shown ? next : withGroup(next, key, { pinned: [...groupOf(state, key).pinned, unit.id] });
}

const takeOut = (state: TreeState, id: string, from: string): TreeState =>
  counted(withoutUnit(state, id, from), from, -1);

/**
 * Moves the units above a fresh answer to where it says they are. Without this, two units that
 * someone else swapped would each hold the other, and neither would be drawn.
 */
function followPath(state: TreeState, path: OrgUnit['path']): TreeState {
  return path.reduce((now, { id }, index) => {
    const unit = now.units[id];
    const from = now.placedIn[id];
    const to = path[index - 1]?.id ?? TOP;
    const known = to === TOP || now.units[to] !== undefined;
    if (!unit || from === undefined || from === to || !known) {
      return now;
    }
    const moved = takeOut(now, id, from);
    const placed =
      groupOf(moved, to).status === 'idle' ? withUnits(moved, [unit], to) : pin(moved, to, unit);
    return counted(placed, to, 1);
  }, state);
}

function putIn(state: TreeState, unit: OrgUnit): TreeState {
  const key = groupKeyOf(unit);
  const placed =
    groupOf(state, key).status === 'idle' ? withUnits(state, [unit], key) : pin(state, key, unit);
  const counted1 = counted(placed, unit.parentId ?? undefined, 1);
  return unit.parentId === null ? counted1 : expand(counted1, unit.parentId);
}

const expand = (state: TreeState, id: string): TreeState => ({
  ...state,
  expanded: unique([...state.expanded, id]),
});

function deleted(state: TreeState, id: string): TreeState {
  const from = state.placedIn[id] ?? TOP;
  const next = takeOut(state, id, from);
  const units = { ...next.units };
  delete units[id];
  const groups = { ...next.groups };
  delete groups[id];
  const parentKey = from === TOP ? null : from;
  const focused = state.focused === id ? parentKey : state.focused;
  return { ...next, units, groups, expanded: without(next.expanded, id), focused };
}

/** Puts a unit whose name or place changed where the API would list it. */
function inOrder(state: TreeState, id: string): TreeState {
  const key = state.placedIn[id];
  const unit = state.units[id];
  const group = groupOf(state, key ?? TOP);
  return key === undefined || !unit || group.status === 'idle'
    ? state
    : withGroup(state, key, withInOrder(group, state.units, unit));
}

function saved(state: TreeState, unit: OrgUnit): TreeState {
  const renamed = state.units[unit.id]?.name !== unit.name;
  const next = withUnits(state, [unit], state.placedIn[unit.id] ?? groupKeyOf(unit));
  // Only a new name moves a unit. A change of who is in it is saved too, and must not.
  return renamed ? inOrder(next, unit.id) : next;
}

function changed(state: TreeState, action: TreeAction): TreeState {
  switch (action.type) {
    case 'saved':
      return saved(state, action.unit);
    case 'added':
      return putIn(state, action.unit);
    case 'moved':
      return inOrder(
        putIn(takeOut(state, action.unit.id, action.from), action.unit),
        action.unit.id,
      );
    case 'deleted':
      return deleted(state, action.id);
    default:
      return state;
  }
}

/** Every change to what the tree holds and shows. */
export function treeReducer(state: TreeState, action: TreeAction): TreeState {
  switch (action.type) {
    case 'loading':
      return withGroup(state, action.group, { status: 'loading' });
    case 'loaded':
      return loaded(state, action);
    case 'failed':
      return withGroup(state, action.group, { status: 'failed' });
    case 'pin':
      return pin(state, action.group, action.unit);
    case 'expand':
      return expand(state, action.id);
    case 'collapse':
      return { ...state, expanded: without(state.expanded, action.id), focused: action.id };
    case 'focus':
      return { ...state, focused: action.key };
    default:
      return { ...changed(state, action), edits: state.edits + 1 };
  }
}
