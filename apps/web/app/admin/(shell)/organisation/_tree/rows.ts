import { groupOf, itemsOf, TOP, type TreeState } from './tree-state';

interface RowBase {
  key: string;
  /** 1 at the top. */
  level: number;
  /** The key of the unit row this row sits under, or null at the top. */
  parentKey: string | null;
}

export interface UnitRow extends RowBase {
  kind: 'unit';
  id: string;
  /** Null when the unit has nothing under it, so it is not drawn as one that opens. */
  expanded: boolean | null;
  posinset: number;
  /** -1 when the size of the group is not known yet. */
  setsize: number;
}

/** A row about a group rather than a unit: it loads, failed, or has more to show. */
export interface GroupRow extends RowBase {
  kind: 'loading' | 'failed' | 'more';
  group: string;
}

export type Row = UnitRow | GroupRow;

export const moreKey = (group: string): string => `more:${group}`;
export const statusKey = (group: string): string => `status:${group}`;

// Until every page is in, the size is what the unit above counts; the top has none to count it.
function sizeOf(state: TreeState, group: string, shown: number): number {
  const { status, next } = groupOf(state, group);
  if (next === null && status === 'loaded') {
    return shown;
  }
  return group === TOP ? -1 : Math.max(state.units[group]?.childCount ?? 0, shown);
}

// The count may be older than what has been found under it since.
const opens = (state: TreeState, id: string): boolean =>
  (state.units[id]?.childCount ?? 0) > 0 || itemsOf(state, id).length > 0;

function groupRows(state: TreeState, group: string, level: number): Row[] {
  const { status, next } = groupOf(state, group);
  const parentKey = group === TOP ? null : group;
  const base = { level, parentKey, group };
  if (status === 'loading' || status === 'failed') {
    return [{ ...base, key: statusKey(group), kind: status }];
  }
  return next === null ? [] : [{ ...base, key: moreKey(group), kind: 'more' }];
}

function unitRows(state: TreeState, group: string, level: number): Row[] {
  const ids = itemsOf(state, group).filter((id) => state.units[id] !== undefined);
  const setsize = sizeOf(state, group, ids.length);
  return ids.flatMap((id, index) => {
    const expanded = opens(state, id) ? state.expanded.includes(id) : null;
    const row: UnitRow = {
      key: id,
      kind: 'unit',
      id,
      level,
      parentKey: group === TOP ? null : group,
      expanded,
      posinset: index + 1,
      setsize,
    };
    return expanded ? [row, ...rowsUnder(state, id, level + 1)] : [row];
  });
}

function rowsUnder(state: TreeState, group: string, level: number): Row[] {
  return [...unitRows(state, group, level), ...groupRows(state, group, level)];
}

/** Every row the tree draws, top to bottom, as the WAI-ARIA tree pattern counts them. */
export const rowsOf = (state: TreeState): Row[] => rowsUnder(state, TOP, 1);
