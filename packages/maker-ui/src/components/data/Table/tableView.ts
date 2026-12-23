import type { CellAlign, TableError } from './Table.types';

export type TableView = 'loading' | 'error' | 'empty' | 'rows';

export interface TableViewInput {
  loading: boolean;
  error: TableError | null | undefined;
  rowCount: number;
}

/** What the table body shows: loading, then error, then empty, then the rows. */
export function tableView({ loading, error, rowCount }: TableViewInput): TableView {
  if (loading) {
    return 'loading';
  }
  if (error) {
    return 'error';
  }
  return rowCount === 0 ? 'empty' : 'rows';
}

/** Column alignment with the start default. */
export function cellAlign(align: CellAlign | undefined): CellAlign {
  return align ?? 'start';
}
