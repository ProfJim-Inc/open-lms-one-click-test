import type { MouseEvent, MouseEventHandler } from 'react';

/** Click handler that swallows clicks while an action is pending. */
export function useBusyClick<T extends HTMLElement>(
  busy: boolean,
  onClick: MouseEventHandler<T> | undefined,
): MouseEventHandler<T> {
  return (event: MouseEvent<T>) => {
    if (busy) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
}
