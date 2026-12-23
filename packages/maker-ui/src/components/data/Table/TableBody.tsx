import type { JSX, ReactNode } from 'react';
import { Button } from '../../actions/Button';
import { EmptyState } from '../EmptyState';
import type { TableError, TableProps } from './Table.types';
import { columnSpan } from './TableColGroup';
import type { TableLayout } from './TableColGroup';
import type { TableLabels } from './tableLabels';
import { ErrorBox, StateBox, StateCell } from './TableParts.styles';
import { TableRow } from './TableRow';
import type { TableView } from './tableView';
import type { TableSelectionView } from './useTableSelection';

type BodyProps<Row> = Pick<
  TableProps<Row>,
  | 'columns'
  | 'rows'
  | 'getRowId'
  | 'getRowLabel'
  | 'onRowClick'
  | 'canClickRow'
  | 'rowActions'
  | 'empty'
  | 'error'
  | 'busy'
>;

export interface TableBodyProps<Row> extends BodyProps<Row> {
  view: Exclude<TableView, 'loading'>;
  layout: TableLayout;
  selection: TableSelectionView | null;
  labels: TableLabels;
}

function StateRow({ span, state, children }: { span: number; state: string; children: ReactNode }) {
  return (
    <tr>
      <StateCell colSpan={span} data-state={state}>
        <StateBox data-state={state}>{children}</StateBox>
      </StateCell>
    </tr>
  );
}

function ErrorMessage({ error, retry }: { error: TableError; retry: string }): JSX.Element {
  return (
    <ErrorBox role="alert">
      <span>{error.message}</span>
      {error.onRetry ? (
        <Button variant="secondary" size="sm" onClick={error.onRetry}>
          {retry}
        </Button>
      ) : null}
    </ErrorBox>
  );
}

const defaultEmpty = <EmptyState title="Nothing to show" />;

/** Body rows, or one full-width row for the error or empty state. */
export function TableBody<Row>(props: TableBodyProps<Row>): JSX.Element {
  const { view, layout, columns, error } = props;
  const span = columnSpan(columns.length, layout);
  if (view === 'error' && error) {
    return (
      <tbody>
        <StateRow span={span} state="error">
          <ErrorMessage error={error} retry={props.labels.retry} />
        </StateRow>
      </tbody>
    );
  }
  if (view === 'empty') {
    return (
      <tbody>
        <StateRow span={span} state="empty">
          {props.empty ?? defaultEmpty}
        </StateRow>
      </tbody>
    );
  }
  // Busy: inert blocks pointer, keyboard and focus alike, row actions included, until new rows land.
  return (
    <tbody inert={props.busy || undefined}>
      {props.rows.map((row, index) => rowFor(props, row, index))}
    </tbody>
  );
}

function rowFor<Row>(props: TableBodyProps<Row>, row: Row, index: number): JSX.Element {
  const id = props.getRowId(row);
  return (
    <TableRow
      key={id}
      row={row}
      index={index}
      id={id}
      label={props.getRowLabel?.(row) ?? `row ${index + 1}`}
      columns={props.columns}
      selection={props.selection}
      onRowClick={props.canClickRow?.(row) === false ? undefined : props.onRowClick}
      rowActions={props.rowActions}
    />
  );
}
