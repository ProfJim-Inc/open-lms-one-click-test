import { describe, expect, it } from 'vitest';
import {
  filterOptions,
  listMove,
  moveActive,
  openIndex,
  reconcileActive,
  typeaheadIndex,
  typeaheadQuery,
} from '../listModel';
import { fitPopover, triggerSpace } from '../popoverFit';
import type { SelectOption } from '../option.types';

const OPTIONS: readonly SelectOption[] = [
  { value: 'g6', label: 'Grade 6' },
  { value: 'g7', label: 'Grade 7', disabled: true },
  { value: 'g8', label: 'Grade 8', description: 'Middle school' },
  { value: 'k', label: 'Kindergarten' },
  { value: 'x', label: 'Retired', disabled: true },
];

describe('listMove', () => {
  it.each([
    ['ArrowDown', 'next'],
    ['ArrowUp', 'previous'],
    ['Home', 'first'],
    ['End', 'last'],
    ['ArrowRight', null],
    ['Enter', null],
  ])('%s → %s', (key, move) => {
    expect(listMove(key)).toBe(move);
  });
});

describe('moveActive', () => {
  it.each([
    [0, 'next', 2],
    [2, 'previous', 0],
    [3, 'next', 3],
    [0, 'previous', 0],
    [2, 'first', 0],
    [0, 'last', 3],
    [-1, 'next', 0],
    [-1, 'previous', 3],
  ] as const)('from %i %s lands on %i (no wrap, skips disabled)', (from, move, to) => {
    expect(moveActive(OPTIONS, from, move)).toBe(to);
  });

  it('returns -1 ends for an empty list', () => {
    expect(moveActive([], -1, 'next')).toBe(-1);
    expect(moveActive([], -1, 'last')).toBe(-1);
  });
});

describe('openIndex', () => {
  it.each([
    ['g8', 2],
    ['g7', 0],
    [null, 0],
    ['missing', 0],
  ])('value %s opens on %i', (value, index) => {
    expect(openIndex(OPTIONS, value)).toBe(index);
  });
});

describe('typeaheadIndex', () => {
  it.each([
    ['g', 0, 2],
    ['g', 2, 0],
    ['gr', 0, 0],
    ['grade 8', 0, 2],
    ['k', -1, 3],
    ['r', 0, -1],
    ['z', 0, -1],
  ])('"%s" from %i finds %i', (query, from, index) => {
    expect(typeaheadIndex(OPTIONS, query, from)).toBe(index);
  });
});

describe('filterOptions', () => {
  it.each([
    ['', 5],
    ['  ', 5],
    ['grade', 3],
    ['MIDDLE', 1],
    ['g6', 1],
    ['nothing', 0],
  ])('"%s" keeps %i options', (query, count) => {
    expect(filterOptions(OPTIONS, query)).toHaveLength(count);
  });
});

describe('review hardening', () => {
  it('4715454710: arrows recover from an index past a list that shrank', () => {
    const two = OPTIONS.slice(0, 2);
    expect(moveActive(two, 3, 'next')).toBe(0);
    expect(moveActive(two, 3, 'previous')).toBe(0);
    expect(moveActive(OPTIONS, 9, 'previous')).toBe(3);
  });

  it.each([
    ['g', 'g'],
    ['gg', 'g'],
    ['GgG', 'G'],
    ['gr', 'gr'],
    ['grade 8', 'grade 8'],
    ['\u{1F600}\u{1F600}', '\u{1F600}'],
    ['\u{1D49C}\u{1D49C}\u{1D49C}', '\u{1D49C}'],
    ['\u00C9\u00E9', '\u00C9'],
    ['\u{1F600}a', '\u{1F600}a'],
  ])('4715454724 / 4715636771: buffer "%s" searches for "%s"', (buffer, query) => {
    expect(typeaheadQuery(buffer)).toBe(query);
  });

  it.each([
    [3, 'g6', 3],
    [1, 'g8', 2],
    [7, 'g8', 2],
    [-1, null, 0],
    [7, null, 0],
  ])('reconcileActive keeps %i only while it is valid (value %s → %i)', (active, value, out) => {
    expect(reconcileActive(OPTIONS, active, value)).toBe(out);
  });
});

describe('4715454720: fitPopover', () => {
  it.each([
    [{ above: 500, below: 500 }, 'bottom-start', 390],
    [{ above: 100, below: 390 }, 'bottom-start', 390],
    [{ above: 600, below: 200 }, 'top-start', 390],
    [{ above: 266, below: 262 }, 'top-start', 266],
    [{ above: 250, below: 262 }, 'bottom-start', 262],
  ] as const)('space %o opens %s capped at %i', (space, placement, maxHeight) => {
    expect(fitPopover(space, 390)).toEqual({ placement, maxHeight });
  });

  it('measures room after the 6px gap and 8px margin', () => {
    expect(triggerSpace({ top: 280, bottom: 324 }, 600)).toEqual({ above: 266, below: 262 });
  });
});
