import { describe, expect, it } from 'vitest';
import { visibleCrumbs } from '../crumbsModel';

const shape = (count: number, expanded = false, max?: number): string =>
  visibleCrumbs(count, expanded, max)
    .map((slot) => (slot.kind === 'item' ? String(slot.index) : `…${slot.hidden}`))
    .join(' ');

describe('visibleCrumbs', () => {
  it.each([
    [0, ''],
    [1, '0'],
    [3, '0 1 2'],
    [4, '0 1 2 3'],
    [5, '0 …2 3 4'],
    [9, '0 …6 7 8'],
  ])('%i crumbs show %s', (count, want) => {
    expect(shape(count)).toBe(want);
  });

  it('shows everything once expanded', () => {
    expect(shape(6, true)).toBe('0 1 2 3 4 5');
  });

  it.each([
    [5, 6, '0 1 2 3 4'],
    [5, 2, '0 …2 3 4'],
    [4, 1, '0 …1 2 3'],
  ])('%i crumbs with max %i show %s (never fewer than first, …, last two)', (count, max, want) => {
    expect(shape(count, false, max)).toBe(want);
  });
});
