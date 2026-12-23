import { useLayoutEffect, useRef } from 'react';
import type { FocusEvent, RefObject } from 'react';
import { revealTab } from './revealTab';

const TAB_STOP = '[role="tab"][tabindex="0"]';

function focusIsLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}

/**
 * Focus in a scrolling pill row: a tab focused from the keyboard is brought into view, and when a
 * focused arrow goes away (the row reached that end) focus moves to the tab stop, not the page.
 */
export function useRowFocus(
  row: RefObject<HTMLElement | null>,
  inset: number,
): (event: FocusEvent<HTMLElement>) => void {
  const arrow = useRef<HTMLElement | null>(null);
  const handingOver = useRef(false);
  useLayoutEffect(() => {
    const gone = arrow.current;
    if (!gone || gone.isConnected) {
      return;
    }
    arrow.current = null;
    if (focusIsLost()) {
      // Not revealed: scrolling to the selected pill would undo the scroll that removed the arrow.
      handingOver.current = true;
      row.current?.querySelector<HTMLElement>(TAB_STOP)?.focus({ preventScroll: true });
      handingOver.current = false;
    }
  });
  return (event) => {
    const tab = event.target.getAttribute('role') === 'tab' ? event.target : null;
    arrow.current = tab ? null : event.target;
    // Keyboard focus only: moving the row under a pointer that is mid-click would lose the click.
    if (tab?.matches(':focus-visible') && row.current && !handingOver.current) {
      revealTab(row.current, tab, inset);
    }
  };
}
