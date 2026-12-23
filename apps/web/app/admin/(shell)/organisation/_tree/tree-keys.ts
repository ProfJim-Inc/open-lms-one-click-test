import type { Row } from './rows';

/** What a key press on the tree asks for; null leaves the key to the browser. */
export type TreeCommand =
  | { kind: 'focus'; key: string }
  | { kind: 'expand'; id: string }
  | { kind: 'collapse'; id: string }
  | { kind: 'select'; id: string }
  | { kind: 'more'; group: string }
  | { kind: 'retry'; group: string };

const focusAt = (rows: readonly Row[], index: number): TreeCommand | null => {
  const row = rows[index];
  return row ? { kind: 'focus', key: row.key } : null;
};

function right(rows: readonly Row[], index: number, row: Row): TreeCommand | null {
  if (row.kind !== 'unit' || row.expanded === null) {
    return null;
  }
  return row.expanded ? focusAt(rows, index + 1) : { kind: 'expand', id: row.id };
}

function left(row: Row): TreeCommand | null {
  if (row.kind === 'unit' && row.expanded === true) {
    return { kind: 'collapse', id: row.id };
  }
  return row.parentKey === null ? null : { kind: 'focus', key: row.parentKey };
}

function activate(row: Row): TreeCommand | null {
  switch (row.kind) {
    case 'unit':
      return { kind: 'select', id: row.id };
    case 'more':
      return { kind: 'more', group: row.group };
    case 'failed':
      return { kind: 'retry', group: row.group };
    default:
      return null;
  }
}

type Move = (rows: readonly Row[], index: number, row: Row) => TreeCommand | null;

const MOVES: Readonly<Record<string, Move>> = {
  ArrowDown: (rows, index) => focusAt(rows, index + 1),
  ArrowUp: (rows, index) => focusAt(rows, index - 1),
  Home: (rows) => focusAt(rows, 0),
  End: (rows) => focusAt(rows, rows.length - 1),
  ArrowRight: right,
  ArrowLeft: (_rows, _index, row) => left(row),
  Enter: (_rows, _index, row) => activate(row),
  ' ': (_rows, _index, row) => activate(row),
};

/**
 * The WAI-ARIA tree pattern's keys. Focus and choice are apart: arrows only move focus, so a
 * person can look along the tree without loading every unit they pass.
 */
export function commandFor(
  rows: readonly Row[],
  focused: string | null,
  key: string,
): TreeCommand | null {
  const move = Object.hasOwn(MOVES, key) ? MOVES[key] : undefined;
  if (!move) {
    return null;
  }
  const index = rows.findIndex((row) => row.key === focused);
  const row = rows[index];
  // Focus on a row that is gone (closed or deleted) starts again at the first.
  return row ? move(rows, index, row) : focusAt(rows, 0);
}
