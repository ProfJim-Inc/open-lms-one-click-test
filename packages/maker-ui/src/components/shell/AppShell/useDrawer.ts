import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  tabbables,
  useEscapeKey,
  useFocusTrap,
  useLayer,
  useReturnFocus,
  useScrollLock,
} from '../../internal';
import type { ShellLayout } from './AppShell.types';

export interface Drawer {
  open: boolean;
  show: () => void;
  /** Closes; focus goes back to the menu button. */
  close: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
}

/** Points at the current page's link in the open panel, else its first control. */
function useStartLink(open: boolean, panelRef: RefObject<HTMLElement | null>) {
  const start = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const current = panel?.querySelector<HTMLElement>('[aria-current="page"]');
    start.current = open && panel ? (current ?? tabbables(panel)[0] ?? null) : null;
  }, [open, panelRef]);
  return start;
}

/** Phone nav drawer on the shared overlay hooks: a modal layer with trap, Escape and scroll lock. */
export function useDrawer(layout: ShellLayout): Drawer {
  const [requested, setRequested] = useState(false);
  // Leaving the phone layout drops the request, so the drawer never reopens by itself.
  if (requested && layout !== 'phone') {
    setRequested(false);
  }
  const open = requested && layout === 'phone';
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const isTop = useLayer(open);
  const initialFocus = useStartLink(open, panelRef);
  useScrollLock(open);
  useReturnFocus({ active: open, target: triggerRef });
  useFocusTrap({ root: panelRef, active: open, initialFocus, when: isTop });
  const show = useCallback(() => setRequested(true), []);
  const close = useCallback(() => setRequested(false), []);
  useEscapeKey({
    active: open,
    when: isTop,
    onEscape: (event) => {
      event.preventDefault();
      close();
    },
  });
  return { open, show, close, triggerRef, panelRef };
}
