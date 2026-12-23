import { setTimeout as sleep } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { sharedByKey } from '../shared-work.js';

describe('sharedByKey', () => {
  it('runs the work once for everyone who asks while it is under way', async () => {
    const shared = sharedByKey<number>();
    let runs = 0;
    const work = async () => {
      await sleep(20);
      return ++runs;
    };

    expect(await Promise.all([shared('a', work), shared('a', work), shared('a', work)])).toEqual([
      1, 1, 1,
    ]);
  });

  it('runs it again for whoever asks after it ended, and apart for another key', async () => {
    const shared = sharedByKey<string>();
    const asked: string[] = [];
    const work = (name: string) => () => Promise.resolve(name).finally(() => asked.push(name));

    await shared('a', work('first'));
    await Promise.all([shared('a', work('second')), shared('b', work('other'))]);

    expect(asked.toSorted()).toEqual(['first', 'other', 'second']);
  });

  it('forgets work that failed, so the next one asks afresh', async () => {
    const shared = sharedByKey<string>();

    await expect(shared('a', () => Promise.reject(new Error('down')))).rejects.toThrow('down');

    expect(await shared('a', () => Promise.resolve('back'))).toBe('back');
  });
});
