import { useMemo } from 'react';
import { selectionState, toggleAll, toggleRow } from './selectionModel';
import type { SelectionState } from './selectionModel';
import type { TableSelection } from './Table.types';

export interface TableSelectionView {
  page: SelectionState;
  isSelected: (id: string) => boolean;
  toggle: (id: string) => void;
  toggleAll: () => void;
}

/** Select-all and per-row toggles over the visible page; null when the table has no selection. */
export function useTableSelection(
  selection: TableSelection | undefined,
  pageIds: readonly string[],
): TableSelectionView | null {
  return useMemo(() => {
    if (!selection) {
      return null;
    }
    const { selected, onChange } = selection;
    const chosen = new Set(selected);
    return {
      page: selectionState(selected, pageIds),
      isSelected: (id) => chosen.has(id),
      toggle: (id) => onChange(toggleRow(selected, id)),
      toggleAll: () => onChange(toggleAll(selected, pageIds)),
    };
  }, [selection, pageIds]);
}
