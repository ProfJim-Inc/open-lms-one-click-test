import { useLayoutEffect, useRef } from 'react';
import type { FocusEvent, RefObject } from 'react';

function isLost(last: HTMLButtonElement | null): last is HTMLButtonElement {
  if (!last?.disabled) {
    return false;
  }
  const active = document.activeElement;
  return active === null || active === document.body || active === last;
}

/**
 * When the focused control in `root` becomes disabled (a pager reaching its edge),
 * hands focus to the first enabled match of `selector` in `root` instead of dropping it to the page.
 */
export function useFocusRescue(
  root: RefObject<HTMLElement | null>,
  selector = 'button:not(:disabled)',
): {
  onFocus: (event: FocusEvent<HTMLElement>) => void;
} {
  const last = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (isLost(last.current)) {
      root.current?.querySelector<HTMLElement>(selector)?.focus();
    }
  });
  const onFocus = (event: FocusEvent<HTMLElement>): void => {
    last.current = event.target instanceof HTMLButtonElement ? event.target : null;
  };
  return { onFocus };
}
