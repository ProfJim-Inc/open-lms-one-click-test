import { firstEnabled, lastEnabled } from '../../internal/roving';
import type { SelectOption } from './option.types';

export type ListMove = 'next' | 'previous' | 'first' | 'last';

const KEYS: Record<string, ListMove> = {
  ArrowDown: 'next',
  ArrowUp: 'previous',
  Home: 'first',
  End: 'last',
};

/** The move a key asks for in a vertical listbox, or null. */
export function listMove(key: string): ListMove | null {
  return KEYS[key] ?? null;
}

function step(options: readonly SelectOption[], from: number, by: 1 | -1): number {
  for (let index = from + by; index >= 0 && index < options.length; index += by) {
    if (!options[index]?.disabled) {
      return index;
    }
  }
  return from;
}

/** Next active option for `move`; arrows stop at the ends and skip disabled options. */
export function moveActive(options: readonly SelectOption[], from: number, move: ListMove): number {
  if (move === 'first') {
    return firstEnabled(options);
  }
  if (move === 'last') {
    return lastEnabled(options);
  }
  // A stale index (the list shrank under it) counts as no highlight.
  if (from < 0 || from >= options.length) {
    return move === 'next' ? firstEnabled(options) : lastEnabled(options);
  }
  return step(options, from, move === 'next' ? 1 : -1);
}

/** Where the list opens: the selected enabled option, else the first enabled one. */
export function openIndex(options: readonly SelectOption[], value: string | null): number {
  const selected = options.findIndex((o) => o.value === value && !o.disabled);
  return selected >= 0 ? selected : firstEnabled(options);
}

/** `active` while it still points at an enabled option, else where the list would open. */
export function reconcileActive(
  options: readonly SelectOption[],
  active: number,
  value: string | null,
): number {
  const option = active >= 0 ? options[active] : undefined;
  return option && !option.disabled ? active : openIndex(options, value);
}

/** The query a typeahead buffer searches for: one letter pressed repeatedly cycles by that letter. */
export function typeaheadQuery(buffer: string): string {
  // Code points, not UTF-16 units, so an emoji or other astral character is never split.
  const chars = Array.from(buffer);
  const first = chars[0] ?? '';
  const folded = first.toLocaleLowerCase();
  const repeated = chars.every((char) => char.toLocaleLowerCase() === folded);
  return repeated ? first : buffer;
}

/** First enabled option after `from` (wrapping) whose label starts with `query`; -1 if none. */
export function typeaheadIndex(
  options: readonly SelectOption[],
  query: string,
  from: number,
): number {
  const needle = query.toLocaleLowerCase();
  const count = options.length;
  // A repeated single letter cycles; a longer query keeps the current match if it still fits.
  const start = Math.max(0, query.length > 1 ? from : from + 1);
  for (let offset = 0; offset < count; offset += 1) {
    const index = (((start + offset) % count) + count) % count;
    const option = options[index];
    if (option && !option.disabled && option.label.toLocaleLowerCase().startsWith(needle)) {
      return index;
    }
  }
  return -1;
}

/** Options whose label, description or value contain `query`, case-insensitive. */
export function filterOptions(options: readonly SelectOption[], query: string): SelectOption[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) {
    return [...options];
  }
  return options.filter((o) =>
    [o.label, o.description ?? '', o.value].some((text) =>
      text.toLocaleLowerCase().includes(needle),
    ),
  );
}
