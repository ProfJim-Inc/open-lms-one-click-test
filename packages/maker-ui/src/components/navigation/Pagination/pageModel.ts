/** What a pager knows: a 1-based page, rows per page and the row total (null when unknown). */
export interface PageState {
  page: number;
  pageSize: number;
  total: number | null;
}

/** The rows a page shows and which way the user can move. */
export interface PageWindow {
  /** Clamped 1-based page. */
  page: number;
  /** Page count; null when the total is unknown. */
  pages: number | null;
  /** First row on the page (1-based); 0 when there are no rows. */
  from: number;
  /** Last row on the page. */
  to: number;
  total: number | null;
  hasPrevious: boolean;
  hasNext: boolean;
}

/** Pages needed for `total` rows; always at least 1. */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

/** A whole page between 1 and `pages` (no upper bound when `pages` is null). */
export function clampPage(page: number, pages: number | null): number {
  const whole = Math.max(1, Math.floor(page) || 1);
  return pages === null ? whole : Math.min(whole, pages);
}

/** The page that holds `row` at `pageSize` rows per page. */
export function pageKeepingRow(row: number, pageSize: number): number {
  return Math.floor((Math.max(1, row) - 1) / Math.max(1, pageSize)) + 1;
}

function unknownWindow({ page, pageSize }: PageState, hasMore: boolean): PageWindow {
  const current = clampPage(page, null);
  const from = (current - 1) * pageSize + 1;
  const to = current * pageSize;
  return {
    page: current,
    pages: null,
    from,
    to,
    total: null,
    hasPrevious: current > 1,
    hasNext: hasMore,
  };
}

/** Rows and edges of the current page; `hasMore` decides Next when the total is unknown. */
export function pageWindow(state: PageState, hasMore = true): PageWindow {
  const { pageSize, total } = state;
  if (total === null) {
    return unknownWindow(state, hasMore);
  }
  const pages = pageCount(total, pageSize);
  const page = clampPage(state.page, pages);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return { page, pages, from, to, total, hasPrevious: page > 1, hasNext: page < pages };
}
