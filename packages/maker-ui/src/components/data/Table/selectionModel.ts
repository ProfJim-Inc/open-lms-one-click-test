/** How much of the visible page is selected. */
export type SelectionState = 'none' | 'some' | 'all';

/** Selection of the visible rows, for the select-all checkbox. */
export function selectionState(
  selected: readonly string[],
  pageIds: readonly string[],
): SelectionState {
  const chosen = new Set(selected);
  const count = pageIds.filter((id) => chosen.has(id)).length;
  if (count === 0) {
    return 'none';
  }
  return count === pageIds.length ? 'all' : 'some';
}

/** Adds or removes one row id. */
export function toggleRow(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
}

/** Select-all: a fully selected page clears, otherwise the page is added. Other pages stay. */
export function toggleAll(selected: readonly string[], pageIds: readonly string[]): string[] {
  if (selectionState(selected, pageIds) === 'all') {
    const page = new Set(pageIds);
    return selected.filter((id) => !page.has(id));
  }
  const chosen = new Set(selected);
  return [...selected, ...pageIds.filter((id) => !chosen.has(id))];
}
