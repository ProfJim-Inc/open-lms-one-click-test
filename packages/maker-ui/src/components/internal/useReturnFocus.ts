import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

export interface ReturnFocusOptions {
  active: boolean;
  /** Where focus goes back to; defaults to whatever had focus when `active` turned on. */
  target?: RefObject<HTMLElement | null>;
  /** Only return focus when it is inside this element at close (non-modal panels). */
  onlyFrom?: RefObject<HTMLElement | null>;
}

function shouldReturn(onlyFrom: ReturnFocusOptions['onlyFrom']): boolean {
  const root = onlyFrom?.current;
  return !root || root.contains(document.activeElement);
}

/** Sends focus back to the trigger when an overlay closes or unmounts. */
export function useReturnFocus({ active, target, onlyFrom }: ReturnFocusOptions): void {
  const options = useRef({ target, onlyFrom });
  options.current = { target, onlyFrom };
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const { target: chosen, onlyFrom: within } = options.current;
      const back = chosen?.current ?? before;
      if (back?.isConnected && shouldReturn(within)) {
        back.focus();
      }
    };
  }, [active]);
}
