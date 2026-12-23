import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { rereader } from '../rereader';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('reads once for many asks, at the earliest time asked for', () => {
  const read = vi.fn();
  const again = rereader(read);
  again.within(10_000);
  vi.advanceTimersByTime(6000);
  again.within(10_000);
  vi.advanceTimersByTime(4000);
  expect(read).toHaveBeenCalledTimes(1);
  again.within(10_000);
  again.within(0);
  vi.advanceTimersByTime(0);
  expect(read).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(60_000);
  expect(read).toHaveBeenCalledTimes(2);
});

it('reads twice after the content closed, and never once it is stopped', () => {
  const read = vi.fn();
  const again = rereader(read);
  again.settle();
  vi.advanceTimersByTime(1000);
  expect(read).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(3000);
  expect(read).toHaveBeenCalledTimes(2);
  again.settle();
  again.within(5000);
  again.stop();
  vi.advanceTimersByTime(60_000);
  expect(read).toHaveBeenCalledTimes(2);
});
