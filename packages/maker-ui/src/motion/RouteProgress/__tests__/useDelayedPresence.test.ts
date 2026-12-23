import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDelayedPresence } from '../useDelayedPresence';

const SHOW = 150;
const EXIT = 150;
const run = (active: boolean) =>
  renderHook(({ on }) => useDelayedPresence(on, SHOW, EXIT), { initialProps: { on: active } });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useDelayedPresence (show only waits that last, fade out when done)', () => {
  it('stays hidden for a wait shorter than the show delay', () => {
    const hook = run(true);
    act(() => vi.advanceTimersByTime(SHOW - 1));
    hook.rerender({ on: false });
    act(() => vi.advanceTimersByTime(1000));
    expect(hook.result.current).toBe('hidden');
  });

  it('shows once the wait passes the delay', () => {
    const hook = run(true);
    expect(hook.result.current).toBe('hidden');
    act(() => vi.advanceTimersByTime(SHOW));
    expect(hook.result.current).toBe('shown');
  });

  it('fades out, then unmounts, when the wait ends', () => {
    const hook = run(true);
    act(() => vi.advanceTimersByTime(SHOW));
    hook.rerender({ on: false });
    expect(hook.result.current).toBe('leaving');
    act(() => vi.advanceTimersByTime(EXIT));
    expect(hook.result.current).toBe('hidden');
  });

  it('comes straight back if a new wait starts while fading', () => {
    const hook = run(true);
    act(() => vi.advanceTimersByTime(SHOW));
    hook.rerender({ on: false });
    hook.rerender({ on: true });
    expect(hook.result.current).toBe('shown');
  });
});
