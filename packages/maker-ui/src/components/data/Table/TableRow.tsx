import type { JSX, ReactNode } from 'react';
import { Checkbox } from '../../inputs/Checkbox';
import { rowActivation } from './rowActivation';
import { BodyCell, BodyRow, ControlCell } from './Table.styles';
import type { TableColumn } from './Table.types';
import { cellAlign } from './tableView';
import type { TableSelectionView } from './useTableSelection';

export interface TableRowProps<Row> {
  row: Row;
  index: number;
  id: string;
  label: string;
  columns: readonly TableColumn<Row>[];
  selection: TableSelectionView | null;
  onRowClick?: (row: Row) => void;
  rowActions?: (row: Row) => ReactNode;
}

function SelectCell({
  id,
  label,
  selection,
}: {
  id: string;
  label: string;
  selection: TableSelectionView;
}) {
  return (
    <ControlCell data-control="select">
      <Checkbox
        aria-label={`Select ${label}`}
        checked={selection.isSelected(id)}
        onChange={() => selection.toggle(id)}
      />
    </ControlCell>
  );
}

/** One body row: optional checkbox, the column cells, optional actions; activatable when clickable. */
export function TableRow<Row>(props: TableRowProps<Row>): JSX.Element {
  const { row, index, id, label, columns, selection, onRowClick, rowActions } = props;
  const activation = onRowClick ? rowActivation(() => onRowClick(row)) : {};
  return (
    <BodyRow
      data-row-id={id}
      data-selected={selection?.isSelected(id) || undefined}
      {...activation}
    >
      {selection ? <SelectCell id={id} label={label} selection={selection} /> : null}
      {columns.map((column) => (
        <BodyCell
          key={column.key}
          data-align={cellAlign(column.align)}
          data-pinned={column.pinned || undefined}
        >
          {column.cell(row, index)}
        </BodyCell>
      ))}
      {rowActions ? <ControlCell data-control="actions">{rowActions(row)}</ControlCell> : null}
    </BodyRow>
  );
}
