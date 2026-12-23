import { useEffect } from 'react';
import type { RefObject } from 'react';
import { observeSizes } from '../../internal';
import { revealTab } from './revealTab';

const SELECTED_TAB = '[role="tab"][aria-selected="true"]';

interface RevealOptions {
  /** Off while every pill fits: there is nothing to scroll. */
  active: boolean;
  /** The selected value: a change brings its pill into view. */
  current: string;
  itemCount: number;
  /** Px an arrow covers at each end of the row. */
  inset: number;
}

/**
 * Keeps the selected pill in view: on first render, when the selection changes, and when the row
 * is laid out again (a web font arriving after the first paint, a phone turning).
 */
export function useRevealSelected(
  row: RefObject<HTMLElement | null>,
  options: RevealOptions,
): void {
  const { active, current, itemCount, inset } = options;
  useEffect(() => {
    const box = row.current;
    if (!box || !active) {
      return undefined;
    }
    const reveal = (): void => {
      const selected = box.querySelector<HTMLElement>(SELECTED_TAB);
      if (selected) {
        revealTab(box, selected, inset);
      }
    };
    reveal();
    return observeSizes(box, reveal);
  }, [row, active, current, itemCount, inset]);
}
