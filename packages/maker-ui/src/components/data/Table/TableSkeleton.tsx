import type { JSX } from 'react';
import { Skeleton } from '../../../motion/Skeleton';
import { ControlHeadCell, HeadCell, TableRoot } from './Table.styles';
import type { TableColumn } from './Table.types';
import { TableColGroup } from './TableColGroup';
import type { TableLayout } from './TableColGroup';
import { cellAlign } from './tableView';
import { SkeletonCell } from './TableParts.styles';

// Text widths per column; a fixed table keeps renders stable.
const WIDTHS = ['72%', '56%', '64%', '48%', '60%', '52%'];

export interface TableSkeletonProps<Row> {
  columns: readonly TableColumn<Row>[];
  layout: TableLayout;
  rows: number;
  minWidth: number;
}

function SkeletonRow<Row>({
  columns,
  layout,
  row,
}: Omit<TableSkeletonProps<Row>, 'rows' | 'minWidth'> & { row: number }) {
  return (
    <tr>
      {layout.selectable ? (
        <SkeletonCell>
          <Skeleton width={18} height={18} radius={4} />
        </SkeletonCell>
      ) : null}
      {columns.map((column, col) => (
        <SkeletonCell key={column.key} data-align={cellAlign(column.align)}>
          <Skeleton variant="text" width={WIDTHS[(row + col) % WIDTHS.length]} />
        </SkeletonCell>
      ))}
      {layout.actions ? (
        <SkeletonCell>
          <Skeleton width={24} height={24} radius={6} />
        </SkeletonCell>
      ) : null}
    </tr>
  );
}

/** Loading table: the real header and widths over shimmering rows; decorative. */
export function TableSkeleton<Row>({
  columns,
  layout,
  rows,
  minWidth,
}: TableSkeletonProps<Row>): JSX.Element {
  return (
    <TableRoot aria-hidden="true" style={{ minWidth }} data-table-skeleton="">
      <TableColGroup columns={columns} layout={layout} />
      <thead>
        <tr>
          {layout.selectable ? <ControlHeadCell /> : null}
          {columns.map((column) => (
            <HeadCell key={column.key} data-align={cellAlign(column.align)}>
              {column.hideHeader ? null : column.header}
            </HeadCell>
          ))}
          {layout.actions ? <ControlHeadCell data-control="actions" /> : null}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, row) => (
          <SkeletonRow key={row} columns={columns} layout={layout} row={row} />
        ))}
      </tbody>
    </TableRoot>
  );
}
