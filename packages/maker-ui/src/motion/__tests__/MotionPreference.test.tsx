import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MotionPreference, useMotionReduced } from '../shared/MotionPreference';
import { stubReducedMotion } from './helpers/matchMedia';

afterEach(() => vi.unstubAllGlobals());

function forced(reducedMotion: boolean) {
  return ({ children }: { children: ReactNode }) => (
    <MotionPreference reducedMotion={reducedMotion}>{children}</MotionPreference>
  );
}

describe('useMotionReduced', () => {
  it('follows the OS setting with no preference set', () => {
    stubReducedMotion(true);
    expect(renderHook(() => useMotionReduced()).result.current).toBe(true);
  });

  it('is false with no OS setting and no preference', () => {
    stubReducedMotion(false);
    expect(renderHook(() => useMotionReduced()).result.current).toBe(false);
  });

  it('is true when a MotionPreference forces it', () => {
    stubReducedMotion(false);
    const { result } = renderHook(() => useMotionReduced(), { wrapper: forced(true) });
    expect(result.current).toBe(true);
  });

  it('never re-enables motion the OS turned off', () => {
    stubReducedMotion(true);
    const { result } = renderHook(() => useMotionReduced(), { wrapper: forced(false) });
    expect(result.current).toBe(true);
  });

  it('keeps an outer forced setting when a nested provider omits it', () => {
    stubReducedMotion(false);
    const { result } = renderHook(() => useMotionReduced(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MotionPreference reducedMotion>
          <MotionPreference>{children}</MotionPreference>
        </MotionPreference>
      ),
    });
    expect(result.current).toBe(true);
  });

  it('lets a nested provider force reduced motion under a motion-on parent', () => {
    stubReducedMotion(false);
    const { result } = renderHook(() => useMotionReduced(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MotionPreference>
          <MotionPreference reducedMotion>{children}</MotionPreference>
        </MotionPreference>
      ),
    });
    expect(result.current).toBe(true);
  });
});
