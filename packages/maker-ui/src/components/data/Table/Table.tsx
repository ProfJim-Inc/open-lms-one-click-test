import { useId, useMemo, useRef } from 'react';
import type { HTMLAttributes, JSX } from 'react';
import { SkeletonGroup } from '../../../motion/Skeleton';
import { useScrolledX } from '../../internal';
import { useOverflowing } from '../shared/useOverflowing';
import {
  TableCaption,
  TableFooter,
  TableFrame,
  TableRoot,
  TableScroll,
  TableToolbar,
} from './Table.styles';
import type { TableProps } from './Table.types';
import type { TableLayout } from './TableColGroup';
import { TableBody } from './TableBody';
import { TableColGroup } from './TableColGroup';
import { defaultTableLabels } from './tableLabels';
import type { TableLabels } from './tableLabels';
import { TableHead } from './TableHead';
import { TableSkeleton } from './TableSkeleton';
import { tableView } from './tableView';
import type { TableView } from './tableView';
import { useTableSelection } from './useTableSelection';
import type { TableSelectionView } from './useTableSelection';

const DEFAULT_MIN_WIDTH = 640;

// An overflowing scroll box is a named, focusable region so keyboard users can scroll it.
const scrollRegion = (overflowing: boolean, labelledBy: string): HTMLAttributes<HTMLDivElement> =>
  overflowing ? { tabIndex: 0, role: 'region', 'aria-labelledby': labelledBy } : {};

interface ContentProps<Row> {
  props: TableProps<Row>;
  captionId: string;
  layout: TableLayout;
  view: TableView;
  selection: TableSelectionView | null;
  labels: TableLabels;
}

function TableContent<Row>(content: ContentProps<Row>) {
  const { props, captionId, layout, view, selection, labels } = content;
  return (
    <TableRoot
      style={{ minWidth: props.minWidth ?? DEFAULT_MIN_WIDTH }}
      aria-busy={props.busy || undefined}
    >
      <TableCaption id={captionId} data-hidden={!props.showCaption}>
        {props.caption}
      </TableCaption>
      <TableColGroup columns={props.columns} layout={layout} />
      <TableHead
        columns={props.columns}
        layout={layout}
        sort={props.sort}
        onSortChange={props.onSortChange}
        selection={selection}
        labels={labels}
      />
      {view === 'loading' ? null : (
        <TableBody {...props} view={view} layout={layout} selection={selection} labels={labels} />
      )}
    </TableRoot>
  );
}

/** Maker data table (v14 `.tbl`): controlled sort and selection, states, toolbar and footer slots. */
export function Table<Row>(props: TableProps<Row>): JSX.Element {
  const { caption, columns, rows, loading = false } = props;
  const captionId = useId();
  const scroll = useRef<HTMLDivElement>(null);
  const pageIds = useMemo(() => rows.map(props.getRowId), [rows, props.getRowId]);
  const selection = useTableSelection(props.selection, pageIds);
  const layout = { selectable: Boolean(selection), actions: Boolean(props.rowActions) };
  const view = tableView({ loading, error: props.error, rowCount: rows.length });
  const overflowing = useOverflowing(scroll, `${view}:${rows.length}`);
  useScrolledX(scroll);
  const skeleton = (
    <TableSkeleton
      columns={columns}
      layout={layout}
      rows={props.loadingRows ?? 5}
      minWidth={props.minWidth ?? DEFAULT_MIN_WIDTH}
    />
  );
  const labels = { ...defaultTableLabels, ...props.labels };
  const content = { props, captionId, layout, view, selection, labels };
  return (
    <TableFrame className={props.className} data-table-view={view}>
      {props.toolbar ? <TableToolbar>{props.toolbar}</TableToolbar> : null}
      <TableScroll
        ref={scroll}
        style={{ maxHeight: props.maxHeight }}
        {...scrollRegion(overflowing, captionId)}
      >
        <SkeletonGroup loading={loading} label={caption} fallback={skeleton}>
          <TableContent {...content} />
        </SkeletonGroup>
      </TableScroll>
      {props.footer ? <TableFooter>{props.footer}</TableFooter> : null}
    </TableFrame>
  );
}
