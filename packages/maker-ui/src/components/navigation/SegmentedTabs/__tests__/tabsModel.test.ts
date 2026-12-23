import { describe, expect, it } from 'vitest';
import { moveTab, tabMove, tabStop } from '../tabsModel';

const items = [
  { value: 'a' },
  { value: 'b', disabled: true },
  { value: 'c' },
  { value: 'd' },
  { value: 'e', disabled: true },
];

describe('tabMove', () => {
  it.each([
    ['ArrowRight', 'next'],
    ['ArrowLeft', 'previous'],
    ['Home', 'first'],
    ['End', 'last'],
    ['ArrowDown', null],
    ['a', null],
  ])('%s → %s', (key, move) => {
    expect(tabMove(key)).toBe(move);
  });
});

describe('moveTab', () => {
  it.each([
    [0, 'next', 2],
    [2, 'previous', 0],
    [3, 'next', 0],
    [0, 'previous', 3],
    [3, 'first', 0],
    [0, 'last', 3],
  ] as const)('from %i %s lands on %i', (from, move, to) => {
    expect(moveTab(items, from, move)).toBe(to);
  });

  it('stays put when nothing else is enabled', () => {
    expect(moveTab([{ disabled: false }, { disabled: true }], 0, 'next')).toBe(0);
  });
});

describe('tabStop', () => {
  it.each([
    ['c', 2],
    ['b', 0],
    [undefined, 0],
    ['zzz', 0],
  ])('value %s → index %i', (value, index) => {
    expect(tabStop(items, value)).toBe(index);
  });
});
