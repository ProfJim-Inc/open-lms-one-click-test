<!-- index: typed columns; controlled sort (`aria-sort`) and selection; states; toolbar and footer slots -->

# Table

Maker data table (v14 `.tbl`) for learners, the safety queue, billing and prompts. A semantic `<table>` with controlled sort and selection, loading, empty and error states, row activation, a row-actions slot, a toolbar slot for search and filters, and a footer slot for `Pagination`. Data fetching, filtering and paging stay in the app.

```tsx
import { Menu, Pagination, Table } from '@open-lms/maker-ui';
import type { TableColumn } from '@open-lms/maker-ui';

const columns: TableColumn<Learner>[] = [
  { key: 'name', header: 'Learner', sortable: true, width: '34%', cell: (r) => r.name },
  { key: 'minutes', header: 'Minutes', align: 'end', sortable: true, cell: (r) => r.minutes },
];

<Table
  caption="Learners"
  columns={columns}
  rows={page.rows}
  getRowId={(r) => r.id}
  getRowLabel={(r) => r.name}
  sort={sort}
  onSortChange={setSort}
  selection={{ selected, onChange: setSelected }}
  onRowClick={(r) => open(r.id)}
  rowActions={(r) => (
    <Menu
      label={`Actions for ${r.name}`}
      items={[
        { id: 'open', label: 'Open', onSelect: () => open(r.id) },
        { id: 'rename', label: 'Rename', onSelect: () => rename(r) },
        { kind: 'divider', id: 'd1' },
        { id: 'archive', label: 'Archive', danger: true, onSelect: () => archive(r) },
      ]}
    />
  )}
  loading={query.isPending}
  error={query.isError ? { message: "Couldn't load learners.", onRetry: query.refetch } : null}
  empty={<EmptyState title="No learners match" />}
  footer={<Pagination page={p} pageSize={size} total={page.total} onPageChange={setP} />}
/>;
```

## Props

| Prop           | Type                            | Default    | Notes                                                   |
| -------------- | ------------------------------- | ---------- | ------------------------------------------------------- |
| `caption`      | `string`                        | required   | accessible name; visually hidden unless `showCaption`   |
| `columns`      | `TableColumn<Row>[]`            | required   | see below                                               |
| `rows`         | `Row[]`                         | required   | the visible page                                        |
| `getRowId`     | `(row) => string`               | required   | React key and selection id                              |
| `getRowLabel`  | `(row) => string`               | "row N"    | checkbox name: "Select Maya Ruiz"                       |
| `sort`         | `SortState \| null`             | none       | controlled `{ key, direction }`                         |
| `onSortChange` | `(sort) => void`                | none       | without it headers are plain text                       |
| `selection`    | `{ selected, onChange }`        | none       | adds the checkbox column                                |
| `loading`      | `boolean`                       | `false`    | `SkeletonGroup` over skeleton rows                      |
| `busy`         | `boolean`                       | `false`    | next page loading: rows dim (`quick` fade), `aria-busy` |
| `loadingRows`  | `number`                        | `5`        |                                                         |
| `error`        | `{ message, onRetry? } \| null` | none       | replaces the rows; `role="alert"`, Retry                |
| `empty`        | `ReactNode`                     | "Nothing…" | usually an `EmptyState`                                 |
| `onRowClick`   | `(row) => void`                 | none       | rows become focusable and activatable                   |
| `rowActions`   | `(row) => ReactNode`            | none       | 56px end column, usually a `Menu`; hidden header        |
| `toolbar`      | `ReactNode`                     | none       | v14 `.tbar`: a count, `SearchField` and filters         |
| `footer`       | `ReactNode`                     | none       | v14 `.tfoot`; pass `Pagination`                         |
| `maxHeight`    | `number \| string`              | none       | scroll box height; keeps the sticky header in view      |
| `minWidth`     | `number`                        | `640`      | below it the table scrolls in its own box               |
| `labels`       | `Partial<TableLabels>`          | English    | `selectAll`, `actions`, `retry`                         |

`TableColumn<Row>`: `key`, `header`, `cell(row, index)`, `align` (`start` \| `end` \| `center`; `end` uses tabular figures), `width`, `sortable`, `sortFirst` (first direction, e.g. `descending` for counts), `hideHeader`, `pinned` (first column only: stays in view while the table scrolls sideways, with an edge line only while scrolled; not pinned under the `sm` breakpoint).

## Behaviour

- **Labels:** `labels` translates the strings the table renders itself: the select-all name ("Select all rows"), the hidden actions header ("Actions") and the error button ("Retry"). Missing keys keep `defaultTableLabels`.

- **Sort:** a sortable header holds a button named by the header. Pressing it calls `onSortChange` with `nextSort()`: the same column flips, a new column starts at `sortFirst`. Only the sorted header carries `aria-sort`. `sortRows()` sorts local rows with unknowns last.
- **Selection:** select-all covers the visible rows. It is checked when all are selected and indeterminate (`aria-checked="mixed"`) when some are; pressing it then selects the page, and pressing a full page clears it. Selections on other pages are kept. The models are `selectionState`, `toggleRow` and `toggleAll`.
- **Rows:** with `onRowClick`, each row is a tab stop; click, Enter or Space activates it. Clicks and keys on inner controls (checkbox, links, row actions) never activate the row, nor do clicks inside a portal the row owns, such as an open row `Menu`. Choosing a menu item returns focus to the row's menu button. For a real link, render an `<a>` in a cell.
- **Scroll:** the table never widens the page; it scrolls inside its box. When the content overflows, the box becomes a focusable region named by the caption so keyboard users can scroll it. The header is sticky inside the box.
- **States:** loading shows the real header and widths over skeleton rows after the shared 300ms delay, with a "Loading {caption}" status. Error and empty render one row across every column.
- **Reduced motion:** the skeleton goes static.

## Do

- Keep headers short text, so the sort button has a clear name.
- Pass `getRowLabel` whenever there is selection or row actions.

## Don't

- Don't build a menu into the table: pass the overlays `Menu` through `rowActions`.

## Examples

`tableExamples`: Sort, select, row actions and pager; Billing: end-aligned numbers; Sticky header in a fixed-height box; Loading; Empty; Error then retry.
