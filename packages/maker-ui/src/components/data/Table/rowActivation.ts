import type { KeyboardEvent, MouseEvent } from 'react';

const CONTROLS =
  'a, button, input, select, textarea, label, [role="button"], [role="menuitem"], [contenteditable="true"]';

/** True when the event started on a control in the row, or in a portal it owns (a row Menu). */
export function fromInnerControl(event: { target: EventTarget | null; currentTarget: Element }) {
  const target = event.target instanceof Node ? event.target : null;
  if (!target || !event.currentTarget.contains(target)) {
    return true;
  }
  const control = target instanceof Element ? target.closest(CONTROLS) : null;
  return Boolean(control && control !== event.currentTarget);
}

const ACTIVATION_KEYS = new Set(['Enter', ' ']);

export interface RowActivationProps {
  tabIndex: number;
  'data-interactive': 'true';
  onClick: (event: MouseEvent<HTMLTableRowElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => void;
}

/** Click, Enter or Space on the focused row activates it; inner controls are left alone. */
export function rowActivation(activate: () => void): RowActivationProps {
  return {
    tabIndex: 0,
    'data-interactive': 'true',
    onClick: (event) => {
      if (!fromInnerControl(event)) {
        activate();
      }
    },
    onKeyDown: (event) => {
      if (event.target === event.currentTarget && ACTIVATION_KEYS.has(event.key)) {
        event.preventDefault();
        activate();
      }
    },
  };
}
