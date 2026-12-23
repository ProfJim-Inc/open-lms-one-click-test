// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { aUnit } from '../../../../../../test/org-units';
import { rowsOf } from '../rows';
import { emptyTree, treeReducer, TOP } from '../tree-state';
import { isTyped, matchAfter } from '../type-ahead';

const UNITS = ['Harbour', 'Mill', 'Marina', 'Quay'].map((name) => aUnit({ name }));
const state = treeReducer(emptyTree(), {
  type: 'loaded',
  group: TOP,
  units: UNITS,
  next: 'n',
  more: false,
});
const find = (from: string | null, typed: string) =>
  UNITS.find((unit) => unit.id === matchAfter(rowsOf(state), state.units, from, typed))?.name;
const idOf = (name: string) => UNITS.find((unit) => unit.name === name)?.id ?? null;

describe('finding a unit by typing', () => {
  it('goes to the next unit that starts with the letter, whatever its case', () => {
    expect(find(idOf('Harbour'), 'm')).toBe('Mill');
    expect(find(idOf('Mill'), 'M')).toBe('Marina');
  });

  it('goes round to the start', () => {
    expect(find(idOf('Marina'), 'h')).toBe('Harbour');
  });

  it('stays on the row while the word still fits it', () => {
    expect(find(idOf('Mill'), 'mi')).toBe('Mill');
    expect(find(idOf('Mill'), 'ma')).toBe('Marina');
  });

  it('finds nothing when nothing fits', () => {
    expect(find(idOf('Mill'), 'z')).toBeUndefined();
  });

  it('counts letters as typing, but not Space or named keys', () => {
    expect(['a', 'é', ' ', 'Enter', 'ArrowDown'].map(isTyped)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});
