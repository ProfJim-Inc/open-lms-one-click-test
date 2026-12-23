import type { ColorSwatch } from './ColorPicker.types';
import { parseHex, sameColour } from './colorModel';

type Move = (index: number, last: number) => number;

// Radio-group keys: arrows wrap, Home and End jump to the ends.
const MOVES: Record<string, Move> = {
  ArrowRight: (i, last) => (i >= last ? 0 : i + 1),
  ArrowDown: (i, last) => (i >= last ? 0 : i + 1),
  ArrowLeft: (i, last) => (i <= 0 ? last : i - 1),
  ArrowUp: (i, last) => (i <= 0 ? last : i - 1),
  Home: () => 0,
  End: (_, last) => last,
};

/** Swatch a key moves to, or null when the key does not navigate. */
export function swatchMove(key: string, index: number, count: number): number | null {
  const move = MOVES[key];
  return move && count > 0 ? move(index, count - 1) : null;
}

/** Valid swatches with hex values normalised; bad entries and repeats of a colour are dropped. */
export function toSwatches(list: readonly (string | ColorSwatch)[]): Required<ColorSwatch>[] {
  const seen = new Set<string>();
  return list.flatMap((item) => {
    const swatch = typeof item === 'string' ? { value: item } : item;
    const hex = parseHex(swatch.value);
    if (!hex || seen.has(hex)) {
      return [];
    }
    seen.add(hex);
    return [{ value: hex, label: swatch.label ?? hex }];
  });
}

/** The swatch in the tab order: the chosen one, else the first. */
export function swatchTabStop(swatches: readonly ColorSwatch[], value: string): number {
  const chosen = swatches.findIndex((s) => sameColour(s.value, value));
  return Math.max(chosen, 0);
}
