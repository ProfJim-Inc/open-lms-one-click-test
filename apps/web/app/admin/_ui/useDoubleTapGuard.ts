'use client';

import { useEffect, useRef, type MouseEvent } from 'react';
import { DOUBLE_TAP_MS } from './double-tap';

/** Marks the bar with each step's own buttons. */
export const BAR = 'data-step-buttons';

interface Press {
  step: string;
  at: number;
  inBar: boolean;
}

/**
 * Each step puts its own buttons where the last ones were, so the second half of a double tap
 * would skip a step, or submit a form nobody has reviewed. That press does nothing. A press
 * anywhere else in between means it is no double tap.
 */
export function useDoubleTapGuard(step: string): (event: MouseEvent) => void {
  const last = useRef<Press | null>(null);
  return (event) => {
    const inBar = event.target instanceof Element && event.target.closest(`[${BAR}]`) !== null;
    const at = performance.now();
    const before = last.current;
    if (inBar && before?.inBar && before.step !== step && at - before.at < DOUBLE_TAP_MS) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    last.current = { step, at, inBar };
  };
}

/**
 * The same for a step that is a page of its own. The press that led to it was on another page, so
 * the page's arrival counts as that press.
 */
export function useArrivalGuard(): (event: MouseEvent) => void {
  const arrived = useRef<number | null>(null);
  useEffect(() => {
    arrived.current = performance.now();
  }, []);
  return (event) => {
    const inBar = event.target instanceof Element && event.target.closest(`[${BAR}]`) !== null;
    const since = arrived.current === null ? 0 : performance.now() - arrived.current;
    if (!inBar) {
      arrived.current = -Infinity;
    } else if (since < DOUBLE_TAP_MS) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
}
