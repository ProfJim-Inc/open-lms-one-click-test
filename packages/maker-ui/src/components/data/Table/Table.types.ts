import type { ReactNode } from 'react';
import type { TableLabels } from './tableLabels';

export type SortDirection = 'ascending' | 'descending';

/** The sorted column and its direction (controlled). */
export interface SortState {
  key: string;
  direction: SortDirection;
}

/** A value a column sorts by; `null` is unknown and sorts last. */
export type SortValue = string | number | null;

export type CellAlign = 'start' | 'end' | 'center';

export interface TableColumn<Row> {
  /** Stable id; also the sort key. */
  key: string;
  /** Header content; keep it text so the sort button has a name. */
  header: ReactNode;
  /** Cell renderer. */
  cell: (row: Row, index: number) => ReactNode;
  /** `end` for numbers (tabular figures). Defaults to start. */
  align?: CellAlign;
  /** Column width: px number or any CSS length. */
  width?: number | string;
  /** Header becomes a sort button and carries `aria-sort` when sorted. */
  sortable?: boolean;
  /** First direction when this column is picked. Defaults to ascending. */
  sortFirst?: SortDirection;
  /** Keeps the header for assistive tech only (icon columns). */
  hideHeader?: boolean;
  /** First column only: stays in view while the table scrolls sideways. */
  pinned?: boolean;
}

/** Error state: a message and an optional retry. */
export interface TableError {
  message: ReactNode;
  onRetry?: () => void;
}

/** Row selection (controlled): a checkbox column with select-all for the visible rows. */
export interface TableSelection {
  selected: readonly string[];
  onChange: (selected: string[]) => void;
}

export interface TableProps<Row> {
  /** Accessible name of the table; shown as a caption only when `showCaption`. */
  caption: string;
  showCaption?: boolean;
  columns: readonly TableColumn<Row>[];
  /** The visible page of rows. */
  rows: readonly Row[];
  getRowId: (row: Row) => string;
  /** Short name for a row, used in checkbox and action labels ("Select Maya Ruiz"). */
  getRowLabel?: (row: Row) => string;
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  selection?: TableSelection;
  /** Shows skeleton rows (after the shared 300ms delay) inside a SkeletonGroup. */
  loading?: boolean;
  /** The next page or filter is loading while these rows stay: dims the body, sets `aria-busy`. */
  busy?: boolean;
  /** Skeleton rows while loading. Defaults to 5. */
  loadingRows?: number;
  error?: TableError | null;
  /** Shown when there are no rows; usually an `EmptyState`. */
  empty?: ReactNode;
  /** Makes rows focusable and activatable with click, Enter or Space. */
  onRowClick?: (row: Row) => void;
  /** With `onRowClick`: false leaves that row plain (no tab stop, no activation). */
  canClickRow?: (row: Row) => boolean;
  /** Per-row actions at the row end (an IconButton, later a Menu). */
  rowActions?: (row: Row) => ReactNode;
  /** Under the table, usually `Pagination`. */
  footer?: ReactNode;
  /** Above the table, inside its frame (v14 `.tbar`): a count, search and filters. */
  toolbar?: ReactNode;
  /** Scroll box height; set it for the sticky header to stay in view. */
  maxHeight?: number | string;
  /** Below this width the table scrolls inside its box. Defaults to 640. */
  minWidth?: number;
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<TableLabels>;
  className?: string;
}
