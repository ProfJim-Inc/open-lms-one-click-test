import type { HTMLAttributes, ReactNode, Ref } from 'react';
import type { PaginationLabels } from './paginationLabels';

/** What a custom rows-per-page control receives (PR 07's Select plugs in here). */
export interface PageSizeSlotProps {
  value: number;
  options: readonly number[];
  onChange: (size: number) => void;
  /** Accessible name for the control. */
  label: string;
}

export interface PaginationProps extends Omit<HTMLAttributes<HTMLElement>, 'onChange'> {
  /** Current 1-based page; clamped for display, never corrected for you. */
  page: number;
  /** Rows per page. */
  pageSize: number;
  /** Row total; `null` when unknown (range shows "—", Next follows `hasNextPage`). */
  total: number | null;
  onPageChange: (page: number) => void;
  /** Rows per page changed; `onPageChange` follows with the page that keeps the first row. */
  onPageSizeChange?: (size: number) => void;
  /** Defaults to 10, 25, 50. */
  pageSizeOptions?: readonly number[];
  /** Renders the rows-per-page control instead of the built-in segmented choice. */
  pageSizeSlot?: (props: PageSizeSlotProps) => ReactNode;
  /** Whether Next is enabled while `total` is null. Defaults to true. */
  hasNextPage?: boolean;
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<PaginationLabels>;
  ref?: Ref<HTMLElement>;
}
