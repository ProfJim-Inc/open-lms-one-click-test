import type { JSX } from 'react';
import type { TableColumn } from './Table.types';

/** Which fixed control columns a table draws. */
export interface TableLayout {
  selectable: boolean;
  actions: boolean;
}

const toCss = (width: number | string | undefined): string | undefined =>
  typeof width === 'number' ? `${width}px` : width;

/** Column widths, shared by the real table and its skeleton so they line up. */
export function TableColGroup<Row>({
  columns,
  layout,
}: {
  columns: readonly TableColumn<Row>[];
  layout: TableLayout;
}): JSX.Element {
  return (
    <colgroup>
      {layout.selectable ? <col style={{ width: 48 }} /> : null}
      {columns.map((column) => (
        <col key={column.key} style={{ width: toCss(column.width) }} />
      ))}
      {layout.actions ? <col style={{ width: 56 }} /> : null}
    </colgroup>
  );
}

/** Every column the table renders, controls included, for full-width rows. */
export function columnSpan(columnCount: number, layout: TableLayout): number {
  return columnCount + Number(layout.selectable) + Number(layout.actions);
}
