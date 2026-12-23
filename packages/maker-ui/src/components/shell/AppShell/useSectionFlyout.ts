import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { tabbables, useEscapeKey, useLayer, useOutsideClick } from '../../internal';

export interface SectionFlyout {
  open: boolean;
  toggle: () => void;
  /** Closes; `refocus` moves focus back to the trigger (Escape, close button). */
  close: (refocus?: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  panelRef: RefObject<HTMLElement | null>;
}

/** Focuses the current page's link in the opened panel, else its first control. */
function useFocusOnOpen(open: boolean, panelRef: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) {
      return;
    }
    const current = panel.querySelector<HTMLElement>('[aria-current="page"]');
    (current ?? tabbables(panel)[0])?.focus();
  }, [open, panelRef]);
}

/** A non-modal flyout beside the rail: a layer that closes on Escape or a pointer outside it. */
export function useSectionFlyout(): SectionFlyout {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const isTop = useLayer(open);
  const close = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) {
      triggerRef.current?.focus();
    }
  }, []);
  const toggle = useCallback(() => setOpen((was) => !was), []);
  useFocusOnOpen(open, panelRef);
  useOutsideClick({ active: open, inside: [panelRef, triggerRef], onOutside: () => close() });
  useEscapeKey({
    active: open,
    when: isTop,
    onEscape: (event) => {
      event.preventDefault();
      close(true);
    },
  });
  return { open, toggle, close, triggerRef, panelRef };
}
