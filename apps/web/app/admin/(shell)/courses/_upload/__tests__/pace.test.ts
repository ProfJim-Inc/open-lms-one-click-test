// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { percentOf, readableSize, timeLeft } from '../amounts';
import { createPace } from '../pace';

describe('how long is left', () => {
  it('says nothing for the first seconds, then goes by the speed', () => {
    const pace = createPace();
    expect(pace.secondsLeft(0, 0, 1000)).toBeNull();
    expect(pace.secondsLeft(2000, 20, 1000)).toBeNull();
    expect(pace.secondsLeft(10_000, 100, 1000)).toBe(90);
  });

  it('follows a line that got faster', () => {
    const pace = createPace();
    pace.secondsLeft(0, 0, 10_000);
    pace.secondsLeft(20_000, 100, 10_000);
    expect(pace.secondsLeft(40_000, 5000, 10_000)).toBeLessThan(25);
  });

  it('says nothing while nothing moves, or right after a part was lost', () => {
    const pace = createPace();
    pace.secondsLeft(0, 50, 100);
    expect(pace.secondsLeft(9000, 50, 100)).toBeNull();
    expect(pace.secondsLeft(10_000, 40, 100)).toBeNull();
  });

  it.each([
    [null, ''],
    [12, 'Less than a minute left'],
    [61, 'About 2 min left'],
    [3700, 'About 1 h 2 min left'],
  ])('words %s seconds', (seconds, expected) => expect(timeLeft(seconds)).toBe(expected));
});

describe('sizes and shares', () => {
  it.each([
    [10, '1 KB'],
    [8 * 1024 * 1024, '8 MB'],
    [1.44 * 1024 ** 3, '1.4 GB'],
    [250 * 1024 ** 3, '250 GB'],
  ])('%d bytes: %s', (bytes, expected) => expect(readableSize(bytes)).toBe(expected));

  it('never says 100% before every byte has gone', () => {
    expect([
      percentOf({ sentBytes: 999, totalBytes: 1000 }),
      percentOf({ sentBytes: 1000, totalBytes: 1000 }),
    ]).toEqual([99, 100]);
  });
});
