import { describe, expect, it } from 'vitest';
import { markOf, rowsAbove } from '../drop';

const keys = ['a', 'b', 'c'];
const drag = (key: string, index: number) => ({ key, index, shift: 0 });

describe('where a dragged course lands', () => {
  it('is under every row whose middle was passed', () => {
    const rows = [0, 40, 80].map((top) => ({ top, bottom: top + 40 }));
    expect([-5, 19, 21, 61, 200].map((y) => rowsAbove(rows, y))).toEqual([0, 0, 1, 2, 3]);
  });

  it('is marked in front of the next row, or behind the last', () => {
    expect(markOf(keys, drag('c', 0))).toEqual({ key: 'a', side: 'before' });
    expect(markOf(keys, drag('a', 1))).toEqual({ key: 'c', side: 'before' });
    expect(markOf(keys, drag('a', 2))).toEqual({ key: 'c', side: 'after' });
  });

  it('is not marked while nothing would change', () => {
    expect(markOf(keys, null)).toBeNull();
    expect(markOf(keys, drag('b', 1))).toBeNull();
    expect(markOf(['a'], drag('a', 0))).toBeNull();
  });
});
