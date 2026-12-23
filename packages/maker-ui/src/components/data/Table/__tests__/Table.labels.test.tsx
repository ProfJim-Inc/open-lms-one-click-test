import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { Table } from '../Table';
import type { TableColumn, TableProps } from '../Table.types';
import { defaultTableLabels } from '../tableLabels';

interface Row {
  id: string;
  name: string;
}

const COLUMNS: TableColumn<Row>[] = [{ key: 'name', header: 'Nombre', cell: (r) => r.name }];
const ROWS: Row[] = [{ id: 'a', name: 'Maya' }];

function renderTable(props: Partial<TableProps<Row>>) {
  return renderMaker(
    <Table
      caption="Alumnos"
      columns={COLUMNS}
      rows={ROWS}
      getRowId={(r) => r.id}
      selection={{ selected: [], onChange: vi.fn() }}
      rowActions={() => null}
      {...props}
    />,
  );
}

describe('Table labels', () => {
  it('defaults to English', () => {
    expect(defaultTableLabels).toEqual({
      selectAll: 'Select all rows',
      actions: 'Actions',
      retry: 'Retry',
    });
  });

  it('renders translated select-all and actions header', () => {
    renderTable({ labels: { selectAll: 'Seleccionar todas', actions: 'Acciones' } });
    expect(screen.getByRole('checkbox', { name: 'Seleccionar todas' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Acciones' })).toBeInTheDocument();
  });

  it('renders a translated Retry and keeps defaults for missing keys', () => {
    renderTable({
      error: { message: 'Error', onRetry: vi.fn() },
      labels: { retry: 'Reintentar' },
    });
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Select all rows' })).toBeInTheDocument();
  });
});
