import { useEffect, useRef, useState } from 'react';
import { useEscapeKey } from '../../internal';

// Time the pointer has to cross from the trigger onto the bubble (WCAG 1.4.13 hoverable).
export const TOOLTIP_GRACE_MS = 100;

export interface TooltipState {
  open: boolean;
  anchor: HTMLElement | null;
  /** Show after `delay` (hover). */
  schedule: (anchor: HTMLElement) => void;
  /** Show now (keyboard focus). */
  show: (anchor: HTMLElement) => void;
  /** Hide after the grace period, unless the pointer reaches the bubble. */
  leave: () => void;
  /** Keep it open (pointer on the bubble). */
  stay: () => void;
  hide: () => void;
}

/** True when focus came from the keyboard; true where `:focus-visible` is unsupported. */
export function isKeyboardFocus(el: HTMLElement): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

/** Open state and timers for a tooltip; Escape hides it before any layer below sees the key. */
export function useTooltip(delay: number): TooltipState {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const clear = (): void => window.clearTimeout(timer.current);
  useEffect(() => clear, []);
  const show = (el: HTMLElement): void => {
    clear();
    setAnchor(el);
  };
  const hide = (): void => {
    clear();
    setAnchor(null);
  };
  const schedule = (el: HTMLElement): void => {
    clear();
    timer.current = window.setTimeout(() => setAnchor(el), delay);
  };
  const leave = (): void => {
    clear();
    timer.current = window.setTimeout(() => setAnchor(null), TOOLTIP_GRACE_MS);
  };
  const open = anchor !== null;
  const onEscape = (event: KeyboardEvent): void => {
    event.preventDefault();
    hide();
  };
  useEscapeKey({ active: open, capture: true, onEscape });
  return { open, anchor, schedule, show, leave, stay: clear, hide };
}
