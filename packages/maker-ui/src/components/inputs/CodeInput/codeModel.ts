/** Box contents ('' when empty) plus the box to focus next. */
export interface CodeStep {
  cells: string[];
  focus: number;
}

export function toCells(value: string, length: number): string[] {
  return Array.from({ length }, (_, i) => value[i] ?? '');
}

export function keepAllowed(text: string, pattern: RegExp): string {
  return Array.from(text)
    .filter((ch) => pattern.test(ch))
    .join('');
}

/** Writes `text` into the boxes from `index`, focusing the box after the last one written. */
export function fillFrom(cells: readonly string[], index: number, text: string): CodeStep {
  const next = [...cells];
  const chars = Array.from(text).slice(0, cells.length - index);
  chars.forEach((ch, offset) => {
    next[index + offset] = ch;
  });
  return { cells: next, focus: Math.min(index + chars.length, cells.length - 1) };
}

/** Backspace: clears this box, or the previous one when this box is empty. */
export function clearBack(cells: readonly string[], index: number): CodeStep {
  const target = cells[index] ? index : Math.max(index - 1, 0);
  const next = [...cells];
  next[target] = '';
  return { cells: next, focus: target };
}

const MOVES: Record<string, (index: number, last: number) => number> = {
  ArrowLeft: (i) => Math.max(i - 1, 0),
  ArrowRight: (i, last) => Math.min(i + 1, last),
  Home: () => 0,
  End: (_, last) => last,
};

/** Box index a navigation key moves to, or null when the key does not navigate. */
export function moveFor(key: string, index: number, length: number): number | null {
  const move = MOVES[key];
  return move ? move(index, length - 1) : null;
}

export function isComplete(cells: readonly string[]): boolean {
  return cells.every((ch) => ch !== '');
}
