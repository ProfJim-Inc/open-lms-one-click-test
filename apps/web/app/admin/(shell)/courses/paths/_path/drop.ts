interface Span {
  top: number;
  bottom: number;
}

/** The row being dragged, how far it moved, and how many of the others would be above it. */
export interface RowDrag {
  key: string;
  shift: number;
  index: number;
}

/** How many rows a point is past the middle of. */
export const rowsAbove = (rows: readonly Span[], y: number): number =>
  rows.filter(({ top, bottom }) => (top + bottom) / 2 < y).length;

/** Where to draw the line that shows where a row lands. Null while it would stay in its place. */
export function markOf(
  keys: readonly string[],
  drag: RowDrag | null,
): { key: string; side: 'before' | 'after' } | null {
  if (drag === null || keys.indexOf(drag.key) === drag.index) {
    return null;
  }
  const others = keys.filter((key) => key !== drag.key);
  const next = others[drag.index];
  if (next !== undefined) {
    return { key: next, side: 'before' };
  }
  const last = others.at(-1);
  return last === undefined ? null : { key: last, side: 'after' };
}
