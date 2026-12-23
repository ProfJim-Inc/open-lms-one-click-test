import type { SortDirection, SortState, SortValue } from './Table.types';

const flip = (direction: SortDirection): SortDirection =>
  direction === 'ascending' ? 'descending' : 'ascending';

/** Sort after a header press: the same column flips, another column starts at `first`. */
export function nextSort(
  current: SortState | null | undefined,
  key: string,
  first: SortDirection = 'ascending',
): SortState {
  if (current?.key === key) {
    return { key, direction: flip(current.direction) };
  }
  return { key, direction: first };
}

/** `aria-sort` for a header: only the sorted column carries it. */
export function ariaSort(
  sort: SortState | null | undefined,
  key: string,
): SortDirection | undefined {
  return sort?.key === key ? sort.direction : undefined;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Ascending order of two values; unknowns (null) sort after everything. */
export function compareSortValues(a: SortValue, b: SortValue): number {
  if (a === null || b === null) {
    return Number(a === null) - Number(b === null);
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  return collator.compare(String(a), String(b));
}

/** Client-side sort for local rows; unknowns stay last whichever the direction. */
export function sortRows<Row>(
  rows: readonly Row[],
  sort: SortState | null | undefined,
  value: (row: Row, key: string) => SortValue,
): Row[] {
  if (!sort) {
    return [...rows];
  }
  const sign = sort.direction === 'ascending' ? 1 : -1;
  return [...rows].sort((x, y) => {
    const a = value(x, sort.key);
    const b = value(y, sort.key);
    if (a === null || b === null) {
      return compareSortValues(a, b);
    }
    return compareSortValues(a, b) * sign;
  });
}
