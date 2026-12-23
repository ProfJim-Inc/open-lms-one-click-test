<!-- index: range text, rows per page (10/25/50, `pageSizeSlot`), unknown total -->

# Pagination

Primary table pager (v14 `.tfoot`): range text on the left; rows per page, page position and previous/next on the right. Wraps onto two lines when narrow. A `nav` landmark named "Pagination".

```tsx
import { Pagination } from '@open-lms/maker-ui';

<Pagination
  page={page}
  pageSize={pageSize}
  total={total} // number, or null while unknown
  onPageChange={setPage}
  onPageSizeChange={setPageSize}
/>;
```

## Props

Extends `HTMLAttributes<HTMLElement>` (minus `onChange`).

| Prop               | Type                                      | Default          | Notes                                                                  |
| ------------------ | ----------------------------------------- | ---------------- | ---------------------------------------------------------------------- |
| `page`             | `number`                                  | required         | 1-based; clamped for display, never corrected for you                  |
| `pageSize`         | `number`                                  | required         | rows per page                                                          |
| `total`            | `number \| null`                          | required         | `null`: range shows "—", position "Page 3", Next follows `hasNextPage` |
| `onPageChange`     | `(page) => void`                          | required         |                                                                        |
| `onPageSizeChange` | `(size) => void`                          | none             | without it the rows-per-page control is hidden                         |
| `pageSizeOptions`  | `readonly number[]`                       | `[10, 25, 50]`   |                                                                        |
| `pageSizeSlot`     | `(props: PageSizeSlotProps) => ReactNode` | `PageSizeSelect` | replace the rows-per-page control, e.g. with `PageSizeChoice`          |
| `hasNextPage`      | `boolean`                                 | `true`           | only read while `total` is null                                        |
| `labels`           | `Partial<PaginationLabels>`               | English          | `nav`, `previous`, `next`, `rowsPerPage`, `range(view)`, `page(view)`  |

## Behaviour

- **Range:** "Showing 1–10 of 46"; the last partial page shows its real end (41–46); no rows hides the range; numbers are grouped (12,480).
- **Edges:** Previous is disabled on page 1, Next on the last page. When the focused step disables itself, focus moves to the other step instead of dropping to the page.
- **Rows per page:** the default is `PageSizeSelect`, a compact Maker `Select` (v14 `.tfoot select`) named "Rows per page". `PageSizeChoice`, a segmented row of toggle buttons, stays available through `pageSizeSlot`. Changing it calls `onPageSizeChange(size)`, then `onPageChange(page)` with the page that still holds the first visible row.
- The position text is a polite live region.
- Pure maths in `pageModel.ts` (`pageWindow`, `pageCount`, `clampPage`, `pageKeepingRow`).

## Do

- Put it in the table footer; the footer owns the top edge and padding.
- Pass `total={null}` for cursor-paged lists and drive `hasNextPage`.

## Don't

- Don't render a native `<select>` in `pageSizeSlot`; Maker never shows native popups.

## Examples

`paginationExamples`: First page, Last partial page, Large total, No rows, Total unknown, Without rows per page.

## Loading

`PaginationSkeleton` draws the same row (range text, rows per page, page position, two steps) while a table's total loads, so the footer keeps its height. Pass `withPageSize={false}` to match a pager without rows per page.
