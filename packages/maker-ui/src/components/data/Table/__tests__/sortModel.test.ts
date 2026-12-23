import { describe, expect, it } from 'vitest';
import { ariaSort, compareSortValues, nextSort, sortRows } from '../sortModel';
import type { SortState } from '../Table.types';

const asc = (key: string): SortState => ({ key, direction: 'ascending' });
const desc = (key: string): SortState => ({ key, direction: 'descending' });

describe('nextSort', () => {
  it.each([
    {
      name: 'unsorted → ascending',
      current: null,
      key: 'name',
      first: undefined,
      want: asc('name'),
    },
    {
      name: 'ascending → descending',
      current: asc('name'),
      key: 'name',
      first: undefined,
      want: desc('name'),
    },
    {
      name: 'descending → ascending',
      current: desc('name'),
      key: 'name',
      first: undefined,
      want: asc('name'),
    },
    {
      name: 'other column → ascending',
      current: desc('name'),
      key: 'age',
      first: undefined,
      want: asc('age'),
    },
    {
      name: 'descending-first column',
      current: null,
      key: 'mins',
      first: 'descending' as const,
      want: desc('mins'),
    },
    {
      name: 'descending-first toggles',
      current: desc('mins'),
      key: 'mins',
      first: 'descending' as const,
      want: asc('mins'),
    },
  ])('$name', ({ current, key, first, want }) => {
    expect(nextSort(current, key, first)).toEqual(want);
  });
});

describe('ariaSort', () => {
  it.each([
    { sort: null, key: 'name', want: undefined },
    { sort: asc('name'), key: 'name', want: 'ascending' },
    { sort: desc('name'), key: 'name', want: 'descending' },
    { sort: asc('name'), key: 'age', want: undefined },
  ])('$sort.direction on $key → $want', ({ sort, key, want }) => {
    expect(ariaSort(sort, key)).toBe(want);
  });
});

describe('compareSortValues', () => {
  it.each([
    { a: 1, b: 2, want: -1 },
    { a: 2, b: 1, want: 1 },
    { a: 'b', b: 'a', want: 1 },
    { a: 'a', b: 'B', want: -1 },
    { a: 'item 2', b: 'item 10', want: -1 },
    { a: null, b: 1, want: 1 },
    { a: 1, b: null, want: -1 },
    { a: null, b: null, want: 0 },
    { a: 3, b: 3, want: 0 },
  ])('$a vs $b → $want', ({ a, b, want }) => {
    expect(Math.sign(compareSortValues(a, b))).toBe(want);
  });
});

describe('sortRows', () => {
  const rows = [
    { id: 'a', name: 'Maya', mins: 40 },
    { id: 'b', name: 'Ari', mins: null },
    { id: 'c', name: 'Leo', mins: 12 },
  ];
  const value = (row: (typeof rows)[number], key: string) => (key === 'name' ? row.name : row.mins);
  const ids = (list: readonly { id: string }[]) => list.map((r) => r.id);

  it('keeps the input order without a sort', () => {
    expect(ids(sortRows(rows, null, value))).toEqual(['a', 'b', 'c']);
  });

  it('sorts ascending and descending', () => {
    expect(ids(sortRows(rows, asc('name'), value))).toEqual(['b', 'c', 'a']);
    expect(ids(sortRows(rows, desc('name'), value))).toEqual(['a', 'c', 'b']);
  });

  it('puts unknown values last in both directions', () => {
    expect(ids(sortRows(rows, asc('mins'), value))).toEqual(['c', 'a', 'b']);
    expect(ids(sortRows(rows, desc('mins'), value))).toEqual(['a', 'c', 'b']);
  });

  it('never mutates the input', () => {
    sortRows(rows, asc('name'), value);
    expect(ids(rows)).toEqual(['a', 'b', 'c']);
  });
});
