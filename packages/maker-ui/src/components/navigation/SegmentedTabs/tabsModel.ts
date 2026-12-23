import { firstEnabled, moveRoving } from '../../internal/roving';
import type { Disableable, RovingMove } from '../../internal/roving';

export type TabMove = RovingMove;

const KEYS: Record<string, TabMove> = {
  ArrowRight: 'next',
  ArrowLeft: 'previous',
  Home: 'first',
  End: 'last',
};

/** The move a key asks for in a horizontal tab list, or null. */
export function tabMove(key: string): TabMove | null {
  return KEYS[key] ?? null;
}

/** Where focus lands for `move` from `from`, skipping disabled tabs and wrapping on arrows. */
export function moveTab(items: readonly Disableable[], from: number, move: TabMove): number {
  return moveRoving(items, from, move);
}

/** The tab in the tab order: the selected enabled one, else the first enabled one. */
export function tabStop(
  items: readonly (Disableable & { value: string })[],
  value?: string,
): number {
  const selected = items.findIndex((item) => item.value === value && !item.disabled);
  return selected >= 0 ? selected : firstEnabled(items);
}
