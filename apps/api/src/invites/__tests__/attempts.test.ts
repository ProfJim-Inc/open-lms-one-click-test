import { describe, expect, it } from 'vitest';
import { attemptCap } from '../attempts.js';

const MINUTE_MS = 60_000;
const clock = (start = 1_000_000) => {
  const at = { now: start };
  return { now: () => at.now, pass: (ms: number) => void (at.now += ms) };
};
const capOf = (most: number, time = clock()) => ({
  time,
  cap: attemptCap({ most, windowMs: 15 * MINUTE_MS }, time.now),
});
const takeMany = (cap: ReturnType<typeof attemptCap>, key: string, times: number) =>
  Array.from({ length: times }, () => cap.take(key));

describe('attemptCap', () => {
  it('lets through as many tries as it was told, and no more', () => {
    const { cap } = capOf(3);

    expect(takeMany(cap, 'invite-1', 5)).toEqual([true, true, true, false, false]);
  });

  it('counts each key on its own', () => {
    const { cap } = capOf(1);

    expect(cap.take('invite-1')).toBe(true);
    expect(cap.take('invite-2')).toBe(true);
    expect(cap.take('invite-1')).toBe(false);
  });

  it('starts again once the time is over, counted from the first try', () => {
    const { cap, time } = capOf(2);
    cap.take('invite-1');
    time.pass(10 * MINUTE_MS);
    cap.take('invite-1');

    time.pass(5 * MINUTE_MS - 1);
    const justBefore = cap.take('invite-1');
    time.pass(1);

    expect(justBefore).toBe(false);
    expect(takeMany(cap, 'invite-1', 3)).toEqual([true, true, false]);
  });

  it('does not let a refused try push the wait further out', () => {
    const { cap, time } = capOf(1);
    cap.take('invite-1');
    time.pass(14 * MINUTE_MS);
    cap.take('invite-1');

    time.pass(MINUTE_MS);

    expect(cap.take('invite-1')).toBe(true);
  });

  it('forgets a key whose time is over, so it holds no more than is waiting', () => {
    const { cap, time } = capOf(1);
    for (let n = 0; n < 50; n += 1) {
      cap.take(`invite-${n}`);
    }
    expect(cap.size()).toBe(50);

    time.pass(15 * MINUTE_MS);
    cap.take('one-more');

    expect(cap.size()).toBe(1);
  });
});
