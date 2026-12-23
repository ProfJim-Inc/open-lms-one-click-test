import { compareOrgUnits, type OrgUnit } from '@open-lms/contracts';

type Named = Pick<OrgUnit, 'id' | 'name'>;

export interface LoadedUnits {
  /** The ids on the pages loaded so far, in the API's order, without the unit to place. */
  loaded: readonly string[];
  units: Readonly<Record<string, Named>>;
  /** Whether the group has pages that are not loaded yet. */
  hasMore: boolean;
}

/**
 * Where a unit goes among the loaded units of its group: the index to put it at, or null when it
 * sorts past them and a later page will bring it.
 */
export function placeAmong({ loaded, units, hasMore }: LoadedUnits, unit: Named): number | null {
  const at = loaded.findIndex((id) => {
    const other = units[id];
    // The API's own order, so a unit placed here is where a reload shows it.
    return other !== undefined && compareOrgUnits(unit, other) < 0;
  });
  if (at !== -1) {
    return at;
  }
  return hasMore ? null : loaded.length;
}

export interface Shown {
  /** In the API's order, from the pages loaded so far. */
  ids: readonly string[];
  /** Shown after them, until a page brings them. */
  pinned: readonly string[];
  /** The cursor of the next page, or null when there is none. */
  next: string | null;
}

const without = (list: readonly string[], id: string): string[] =>
  list.filter((item) => item !== id);

/**
 * A group with one of its units put where the API would list it. Past the loaded pages the unit
 * is shown last, as a pinned unit is, until its own page is loaded.
 */
export function withInOrder(
  group: Shown,
  units: LoadedUnits['units'],
  unit: Named,
): Pick<Shown, 'ids' | 'pinned'> {
  const loaded = without(group.ids, unit.id);
  const pinned = without(group.pinned, unit.id);
  const at = placeAmong({ loaded, units, hasMore: group.next !== null }, unit);
  return at === null
    ? { ids: loaded, pinned: [...pinned, unit.id] }
    : { ids: [...loaded.slice(0, at), unit.id, ...loaded.slice(at)], pinned };
}
