import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REDUCED_MOTION_QUERY, useReducedMotion } from '../useReducedMotion';

type Listener = (event: MediaQueryListEvent) => void;

interface FakeMediaQuery {
  list: MediaQueryList;
  set: (matches: boolean) => void;
}

function fakeMediaQuery(initial: boolean): FakeMediaQuery {
  const listeners = new Set<Listener>();
  const state = { matches: initial };
  const list = {
    get matches() {
      return state.matches;
    },
    media: REDUCED_MOTION_QUERY,
    addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
  } as unknown as MediaQueryList;
  const set = (matches: boolean): void => {
    state.matches = matches;
    listeners.forEach((listener) => listener({ matches } as MediaQueryListEvent));
  };
  return { list, set };
}

function stubMatchMedia(query: FakeMediaQuery): ReturnType<typeof vi.fn> {
  const spy = vi.fn(() => query.list);
  vi.stubGlobal('matchMedia', spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useReducedMotion', () => {
  it('is true when the user prefers reduced motion', () => {
    const spy = stubMatchMedia(fakeMediaQuery(true));
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
    expect(spy).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  it('is false when the user has no preference', () => {
    stubMatchMedia(fakeMediaQuery(false));
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
  });

  it('follows a live change of the preference', () => {
    const query = fakeMediaQuery(false);
    stubMatchMedia(query);
    const { result } = renderHook(() => useReducedMotion());
    act(() => query.set(true));
    expect(result.current).toBe(true);
  });

  it('is false where matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
  });
});
