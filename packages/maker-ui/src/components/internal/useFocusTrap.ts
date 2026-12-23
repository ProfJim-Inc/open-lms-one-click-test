import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { firstField, tabbables, trapTarget } from './focusables';

export interface FocusTrapOptions {
  root: RefObject<HTMLElement | null>;
  active: boolean;
  /** Element focused on open; else the first field, else the root itself. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Whether Tab should wrap inside `root`; false gives initial focus only (non-modal). */
  trap?: boolean;
  /** Traps only while this returns true (the top layer); defaults to always. */
  when?: () => boolean;
}

// preventScroll: the panel may still be sliding in, and scrolling to it would jump the page.
function focusStart(root: HTMLElement, initial?: RefObject<HTMLElement | null>): void {
  (initial?.current ?? firstField(root) ?? root).focus({ preventScroll: true });
}

function wrapTab(root: HTMLElement, event: KeyboardEvent): void {
  const items = tabbables(root);
  if (items.length === 0) {
    event.preventDefault();
    root.focus();
    return;
  }
  const index = items.indexOf(document.activeElement as HTMLElement);
  const target = trapTarget(items.length, index, event.shiftKey);
  if (target !== null) {
    event.preventDefault();
    items[target]?.focus();
  }
}

/** Keeps Tab inside `root` while active and puts initial focus in it. */
export function useFocusTrap(options: FocusTrapOptions): void {
  const { root, active, initialFocus, trap = true } = options;
  const gate = useRef(options.when);
  gate.current = options.when;
  useEffect(() => {
    const node = root.current;
    if (active && node && !node.contains(document.activeElement)) {
      focusStart(node, initialFocus);
    }
  }, [active, root, initialFocus]);
  useEffect(() => {
    if (!active || !trap) {
      return undefined;
    }
    const ours = (): HTMLElement | null => ((gate.current?.() ?? true) ? root.current : null);
    const onKeyDown = (event: KeyboardEvent): void => {
      const node = ours();
      if (event.key === 'Tab' && node) {
        wrapTab(node, event);
      }
    };
    const onFocusIn = (event: FocusEvent): void => {
      const node = ours();
      if (node && event.target instanceof Node && !node.contains(event.target)) {
        focusStart(node);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [active, trap, root]);
}
