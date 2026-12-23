import type { Place } from './changes';
import type { Draft } from './draft';

interface Span {
  key: string;
  top: number;
  bottom: number;
}

/** Where a module and its items are on the screen. */
export interface ModuleSpan extends Span {
  items: readonly Span[];
}

const middle = ({ top, bottom }: Span): number => (top + bottom) / 2;
const above = (rows: readonly Span[], y: number): number =>
  rows.filter((row) => middle(row) < y).length;

/** The module under a point, or the nearest one. */
function moduleAt(modules: readonly ModuleSpan[], y: number): ModuleSpan | undefined {
  return modules.find(({ bottom }) => y < bottom) ?? modules.at(-1);
}

/** Where an item let go at `y` lands. The item itself is not counted, as it leaves its place. */
export function itemPlace(modules: readonly ModuleSpan[], key: string, y: number): Place | null {
  const module = moduleAt(modules, y);
  return module
    ? {
        moduleKey: module.key,
        index: above(
          module.items.filter((item) => item.key !== key),
          y,
        ),
      }
    : null;
}

/** How many of the other modules are above a module let go at `y`. */
export const moduleIndex = (modules: readonly ModuleSpan[], key: string, y: number): number =>
  above(
    modules.filter((module) => module.key !== key),
    y,
  );

/** What is being dragged, how far, and where it would land. */
export type Drag = { key: string; shift: number } & (
  { of: 'module'; index: number } | { of: 'item'; place: Place }
);

/** Where the page shows that: at a row, or in a module that has none. */
export interface Mark {
  key: string;
  side: 'before' | 'after' | 'inside';
}

function markAmong(rows: readonly { key: string }[], key: string, index: number): Mark | null {
  const others = rows.filter((row) => row.key !== key);
  const next = others[index];
  if (next) {
    return { key: next.key, side: 'before' };
  }
  const last = others.at(-1);
  return last ? { key: last.key, side: 'after' } : null;
}

/** Null while it would land where it already is. */
export function markOf(draft: Draft, drag: Drag): Mark | null {
  const { key } = drag;
  if (drag.of === 'module') {
    const isHere = draft[drag.index]?.key === key;
    return isHere ? null : markAmong(draft, key, drag.index);
  }
  const { moduleKey, index } = drag.place;
  const items = draft.find((module) => module.key === moduleKey)?.items ?? [];
  if (items[index]?.key === key) {
    return null;
  }
  return markAmong(items, key, index) ?? { key: moduleKey, side: 'inside' };
}
