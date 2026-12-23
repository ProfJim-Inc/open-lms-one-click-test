import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withDeadline } from '../deadline.js';

const never = new Promise<string>(() => undefined);

afterEach(() => {
  vi.useRealTimers();
});

describe('withDeadline', () => {
  it('answers with the work when it is done in time', async () => {
    expect(await withDeadline(Promise.resolve('done'), 50, () => 'late')).toBe('done');
  });

  it('answers with what the caller gives for late work, at the deadline', async () => {
    const started = performance.now();

    expect(await withDeadline(never, 40, () => 'late')).toBe('late');

    const took = performance.now() - started;
    expect(took).toBeGreaterThanOrEqual(35);
    expect(took).toBeLessThan(1000);
  });

  it('tells the caller the work is late once, and not at all when it was in time', async () => {
    const onLate = vi.fn(() => 'late');

    await withDeadline(sleep(5, 'done'), 40, onLate);
    await withDeadline(never, 5, onLate);
    await sleep(60);

    expect(onLate).toHaveBeenCalledTimes(1);
  });

  it('fails as the work does when it fails in time', async () => {
    const failing = Promise.reject(new Error('no'));

    await expect(withDeadline(failing, 50, () => 'late')).rejects.toThrow('no');
  });

  it('keeps the first answer when the work ends after the deadline, whichever way', async () => {
    const lateFailure = sleep(20).then(() => Promise.reject(new Error('too late to matter')));

    expect(await withDeadline(lateFailure, 5, () => 'late')).toBe('late');
    await sleep(30);
  });

  it('leaves no timer behind when the work is done in time', async () => {
    vi.useFakeTimers();

    await withDeadline(Promise.resolve('done'), 10_000, () => 'late');

    expect(vi.getTimerCount()).toBe(0);
  });
});
