/** Anything a roving-focus list can skip. */
export interface Disableable {
  disabled?: boolean;
}

/** Next enabled item from `from` in `step` direction, wrapping; `from` itself if none. */
export function nextEnabled(items: readonly Disableable[], from: number, step: 1 | -1): number {
  const count = items.length;
  for (let offset = 1; offset <= count; offset += 1) {
    const index = (((from + step * offset) % count) + count) % count;
    if (!items[index]?.disabled) {
      return index;
    }
  }
  return from;
}

/** First enabled item, or -1. */
export function firstEnabled(items: readonly Disableable[]): number {
  return items.findIndex((item) => !item.disabled);
}

/** Last enabled item, or -1. */
export function lastEnabled(items: readonly Disableable[]): number {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (!items[index]?.disabled) {
      return index;
    }
  }
  return -1;
}

export type RovingMove = 'next' | 'previous' | 'first' | 'last';

/** Where focus lands for `move` from `from`, skipping disabled items and wrapping on next/previous. */
export function moveRoving(items: readonly Disableable[], from: number, move: RovingMove): number {
  if (move === 'first') {
    return firstEnabled(items);
  }
  if (move === 'last') {
    return lastEnabled(items);
  }
  return nextEnabled(items, from, move === 'next' ? 1 : -1);
}
