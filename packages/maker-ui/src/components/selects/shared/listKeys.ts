import type { KeyboardEvent } from 'react';
import { listMove, moveActive } from './listModel';
import type { SelectOption } from './option.types';

export interface ListKeyContext {
  options: readonly SelectOption[];
  active: number;
  setActive: (index: number) => void;
  choose: (index: number) => void;
  /** Closes; `refocus` returns focus to the trigger. */
  close: (refocus: boolean) => void;
}

/** True while an IME is composing; keys then belong to the IME, not the list. */
export function isComposing(event: KeyboardEvent): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/** True for a single printable character with no command modifier. */
export function isPrintable(event: KeyboardEvent): boolean {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
}

/** Arrows, Home, End, Enter and Escape on an open list; returns whether the key was used. */
export function handleListKey(event: KeyboardEvent, ctx: ListKeyContext): boolean {
  if (isComposing(event)) {
    return true;
  }
  const move = listMove(event.key);
  if (move) {
    event.preventDefault();
    ctx.setActive(moveActive(ctx.options, ctx.active, move));
    return true;
  }
  if (event.key === 'Enter') {
    event.preventDefault();
    ctx.choose(ctx.active);
    return true;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    // Keeps a surrounding dialog open.
    event.stopPropagation();
    ctx.close(true);
    return true;
  }
  return false;
}
