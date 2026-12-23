import { describe, expect, it } from 'vitest';
import { selectionState, toggleAll, toggleRow } from '../selectionModel';

const PAGE = ['a', 'b', 'c'];

describe('selectionState', () => {
  it.each([
    { selected: [], page: PAGE, want: 'none' },
    { selected: ['a'], page: PAGE, want: 'some' },
    { selected: ['a', 'b', 'c'], page: PAGE, want: 'all' },
    { selected: ['c', 'a', 'b', 'z'], page: PAGE, want: 'all' },
    { selected: ['z'], page: PAGE, want: 'none' },
    { selected: ['a'], page: [], want: 'none' },
  ])('$selected on $page → $want', ({ selected, page, want }) => {
    expect(selectionState(selected, page)).toBe(want);
  });
});

describe('toggleRow', () => {
  it.each([
    { selected: [], id: 'a', want: ['a'] },
    { selected: ['a'], id: 'a', want: [] },
    { selected: ['a', 'b'], id: 'c', want: ['a', 'b', 'c'] },
    { selected: ['a', 'b', 'c'], id: 'b', want: ['a', 'c'] },
  ])('$id in $selected → $want', ({ selected, id, want }) => {
    expect(toggleRow(selected, id)).toEqual(want);
  });
});

describe('toggleAll', () => {
  it.each([
    { name: 'none → the whole page', selected: [], want: ['a', 'b', 'c'] },
    { name: 'some → the whole page', selected: ['b'], want: ['b', 'a', 'c'] },
    { name: 'all → none of the page', selected: ['a', 'b', 'c'], want: [] },
    { name: 'keeps other pages when adding', selected: ['z'], want: ['z', 'a', 'b', 'c'] },
    { name: 'keeps other pages when clearing', selected: ['z', 'a', 'b', 'c'], want: ['z'] },
  ])('$name', ({ selected, want }) => {
    expect(toggleAll(selected, PAGE)).toEqual(want);
  });
});
