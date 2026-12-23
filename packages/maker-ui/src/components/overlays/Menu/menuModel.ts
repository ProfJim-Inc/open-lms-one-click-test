import type { Disableable, RovingMove } from '../../internal';
import type { MenuEntry, MenuItemEntry } from './Menu.types';

const MOVES: Record<string, RovingMove> = {
  ArrowDown: 'next',
  ArrowUp: 'previous',
  Home: 'first',
  End: 'last',
};

const OPEN_MOVES: Record<string, 'first' | 'last'> = {
  ArrowDown: 'first',
  Enter: 'first',
  ' ': 'first',
  ArrowUp: 'last',
};

/** The move a key asks for inside an open menu, or null. */
export function menuMove(key: string): RovingMove | null {
  return MOVES[key] ?? null;
}

/** Where a key on the closed trigger opens the menu, or null. */
export function openMove(key: string): 'first' | 'last' | null {
  return OPEN_MOVES[key] ?? null;
}

export function isItem(entry: MenuEntry): entry is MenuItemEntry {
  return entry.kind === undefined || entry.kind === 'item';
}

/** Entries as a roving list: dividers, labels and disabled items are skipped. */
export function rovingItems(entries: readonly MenuEntry[]): Disableable[] {
  return entries.map((entry) => ({ disabled: !isItem(entry) || Boolean(entry.disabled) }));
}

// "aa" cycles like "a" (WAI-ARIA typeahead), so repeated presses walk same-letter items.
function normalise(query: string): string {
  const lower = query.toLowerCase();
  return [...lower].every((char) => char === lower[0]) ? (lower[0] ?? '') : lower;
}

/** Next enabled item whose label starts with `query`, searching after `from` and wrapping; -1 if none. */
export function typeaheadMatch(entries: readonly MenuEntry[], query: string, from: number): number {
  const needle = normalise(query);
  const start = needle.length === 1 ? 1 : 0;
  for (let offset = start; offset < entries.length + start; offset += 1) {
    const index = (from + offset) % entries.length;
    const entry = entries[index];
    if (entry && isItem(entry) && !entry.disabled && entry.label.toLowerCase().startsWith(needle)) {
      return index;
    }
  }
  return -1;
}
