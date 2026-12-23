import { describe, expect, it, vi } from 'vitest';
import { shortCache } from '../cache.js';

const clock = () => {
  let now = 1_000_000;
  return { now: () => now, pass: (ms: number) => (now += ms) };
};

describe('the short cache', () => {
  it('reads once and answers again from memory within the time it keeps answers', async () => {
    const time = clock();
    const cache = shortCache<number>({ keepMs: 60_000, maxEntries: 10, now: time.now });
    const read = vi.fn(() => Promise.resolve(1));

    await cache.get('a', read);
    time.pass(59_999);
    await cache.get('a', read);

    expect(read).toHaveBeenCalledTimes(1);
  });

  it('reads again once the answer is as old as the time it keeps answers', async () => {
    const time = clock();
    const cache = shortCache<number>({ keepMs: 60_000, maxEntries: 10, now: time.now });
    let reads = 0;
    const read = () => Promise.resolve(++reads);

    await cache.get('a', read);
    time.pass(60_000);

    expect(await cache.get('a', read)).toBe(2);
  });

  it('never answers one key with what was read for another', async () => {
    const cache = shortCache<string>({ keepMs: 60_000, maxEntries: 10 });
    await cache.get('a', () => Promise.resolve('for a'));
    expect(await cache.get('b', () => Promise.resolve('for b'))).toBe('for b');
  });

  it('shares one read between callers who ask at the same moment', async () => {
    const cache = shortCache<number>({ keepMs: 60_000, maxEntries: 10 });
    const read = vi.fn(() => new Promise<number>((resolve) => setTimeout(() => resolve(7), 5)));

    const answers = await Promise.all([cache.get('a', read), cache.get('a', read)]);

    expect(answers).toEqual([7, 7]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('keeps no failure, so the next caller reads again', async () => {
    const cache = shortCache<number>({ keepMs: 60_000, maxEntries: 10 });
    await expect(cache.get('a', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(await cache.get('a', () => Promise.resolve(3))).toBe(3);
  });

  it('forgets the oldest answer when it is full', async () => {
    const cache = shortCache<string>({ keepMs: 60_000, maxEntries: 2 });
    await cache.get('a', () => Promise.resolve('first a'));
    await cache.get('b', () => Promise.resolve('b'));
    await cache.get('c', () => Promise.resolve('c'));

    expect(await cache.get('a', () => Promise.resolve('second a'))).toBe('second a');
    expect(await cache.get('c', () => Promise.resolve('second c'))).toBe('c');
  });

  it('keeps nothing when told to keep answers for no time', async () => {
    const cache = shortCache<number>({ keepMs: 0, maxEntries: 10 });
    const read = vi.fn(() => Promise.resolve(1));
    await cache.get('a', read);
    await cache.get('a', read);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
