import type { JSX, ReactNode } from 'react';
import { Checkbox } from '../../inputs/Checkbox';
import { SrOnly } from '../shared/SrOnly';
import { ariaSort, nextSort } from './sortModel';
import { ControlHeadCell, HeadCell } from './Table.styles';
import type { SortState, TableColumn } from './Table.types';
import type { TableLayout } from './TableColGroup';
import { cellAlign } from './tableView';
import type { TableLabels } from './tableLabels';
import { SortButton } from './TableParts.styles';
import type { TableSelectionView } from './useTableSelection';
import { ArrowUpIcon } from '../../../icons';

export interface TableHeadProps<Row> {
  columns: readonly TableColumn<Row>[];
  layout: TableLayout;
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  selection?: TableSelectionView | null;
  labels: TableLabels;
}

function headerContent<Row>(column: TableColumn<Row>, props: TableHeadProps<Row>): ReactNode {
  const { sort, onSortChange } = props;
  const label = column.hideHeader ? <SrOnly>{column.header}</SrOnly> : column.header;
  if (!column.sortable || !onSortChange) {
    return label;
  }
  return (
    <SortButton
      type="button"
      onClick={() => onSortChange(nextSort(sort, column.key, column.sortFirst))}
    >
      {label}
      <ArrowUpIcon size={12} strokeWidth={2.2} />
    </SortButton>
  );
}

function SelectAll({ selection, label }: { selection: TableSelectionView; label: string }) {
  return (
    <ControlHeadCell scope="col" data-control="select">
      <Checkbox
        aria-label={label}
        checked={selection.page === 'all'}
        indeterminate={selection.page === 'some'}
        onChange={selection.toggleAll}
      />
    </ControlHeadCell>
  );
}

/** Header row: select-all, column headers with sort buttons and `aria-sort`, actions. */
export function TableHead<Row>(props: TableHeadProps<Row>): JSX.Element {
  const { columns, layout, sort, selection, labels } = props;
  return (
    <thead>
      <tr>
        {layout.selectable && selection ? (
          <SelectAll selection={selection} label={labels.selectAll} />
        ) : null}
        {columns.map((column) => (
          <HeadCell
            key={column.key}
            scope="col"
            data-align={cellAlign(column.align)}
            data-pinned={column.pinned || undefined}
            aria-sort={column.sortable ? ariaSort(sort, column.key) : undefined}
          >
            {headerContent(column, props)}
          </HeadCell>
        ))}
        {layout.actions ? (
          <ControlHeadCell scope="col" data-control="actions">
            <SrOnly>{labels.actions}</SrOnly>
          </ControlHeadCell>
        ) : null}
      </tr>
    </thead>
  );
}
