import { describe, expect, it, vi } from 'vitest';
import { remembered } from '../remembered.js';

describe('remembered', () => {
  it('works an answer out once for each object, also when there is none', () => {
    const make = vi.fn((key: { size?: number }) => key.size);
    const sizeOf = remembered(make);
    const [first, second, empty] = [{ size: 1 }, { size: 1 }, {}];
    expect([sizeOf(first), sizeOf(first), sizeOf(second)]).toEqual([1, 1, 1]);
    expect([sizeOf(empty), sizeOf(empty)]).toEqual([undefined, undefined]);
    expect(make).toHaveBeenCalledTimes(3);
  });
});
