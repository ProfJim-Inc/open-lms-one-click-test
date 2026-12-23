import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { EXAMPLE_AUDIT_TIMEOUT_MS, auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { IconButton } from '../../../actions/IconButton';
import { Table } from '../Table';
import { tableExamples } from '../Table.examples';
import type { SortState, TableColumn, TableProps } from '../Table.types';
import { MoreIcon } from '../../../../icons';

interface Learner {
  id: string;
  name: string;
  minutes: number;
}

const ROWS: Learner[] = [
  { id: 'l1', name: 'Maya Ruiz', minutes: 42 },
  { id: 'l2', name: 'Ari Chen', minutes: 18 },
  { id: 'l3', name: 'Leo Park', minutes: 65 },
];

const COLUMNS: TableColumn<Learner>[] = [
  { key: 'name', header: 'Name', cell: (r) => r.name, sortable: true },
  { key: 'minutes', header: 'Minutes', cell: (r) => r.minutes, align: 'end', sortable: true },
  { key: 'note', header: 'Note', cell: () => '—' },
];

type Props = Partial<TableProps<Learner>>;

function renderTable(props: Props = {}) {
  return renderMaker(
    <Table
      caption="Learners"
      columns={COLUMNS}
      rows={ROWS}
      getRowId={(r) => r.id}
      getRowLabel={(r) => r.name}
      {...props}
    />,
  );
}

function SelectableTable({ rows = ROWS }: { rows?: Learner[] }): JSX.Element {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <Table
      caption="Learners"
      columns={COLUMNS}
      rows={rows}
      getRowId={(r) => r.id}
      getRowLabel={(r) => r.name}
      selection={{ selected, onChange: setSelected }}
    />
  );
}

const header = (name: string) => screen.getByRole('columnheader', { name: new RegExp(name) });
const bodyRows = () => screen.getAllByRole('row').slice(1);

describe('Table structure', () => {
  it('is a semantic table named by its caption', () => {
    renderTable();
    const table = screen.getByRole('table', { name: 'Learners' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
    expect(bodyRows()).toHaveLength(3);
    expect(within(bodyRows()[0]!).getAllByRole('cell')[0]).toHaveTextContent('Maya Ruiz');
  });

  it('marks end-aligned columns on header and cells', () => {
    renderTable();
    expect(header('Minutes')).toHaveAttribute('data-align', 'end');
    expect(within(bodyRows()[0]!).getAllByRole('cell')[1]).toHaveAttribute('data-align', 'end');
  });

  it('renders the footer slot', () => {
    renderTable({ footer: <nav aria-label="Table pages">pager</nav> });
    expect(screen.getByRole('navigation', { name: 'Table pages' })).toBeInTheDocument();
  });

  it('marks a busy table (the next page is loading) while keeping its rows', () => {
    renderTable({ busy: true });
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
    expect(bodyRows().length).toBeGreaterThan(0);
  });

  // One input policy for pointer and keyboard: inert blocks clicks, keys and focus in the body.
  it('makes the body inert while busy, and only then', () => {
    const busy = renderTable({ busy: true, onRowClick: vi.fn() });
    expect(screen.getAllByRole('rowgroup')[1]).toHaveAttribute('inert');
    busy.unmount();
    renderTable({ busy: false, onRowClick: vi.fn() });
    expect(screen.getAllByRole('rowgroup')[1]).not.toHaveAttribute('inert');
  });

  it('renders the toolbar slot above the table, inside the frame', () => {
    renderTable({
      toolbar: (
        <div role="search" aria-label="Filter rows">
          filters
        </div>
      ),
    });
    const toolbar = screen.getByRole('search', { name: 'Filter rows' });
    const table = screen.getByRole('table');
    expect(toolbar.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolbar.closest('[data-table-view]')).toBe(table.closest('[data-table-view]'));
  });
});

describe('Table sort', () => {
  it('puts a sort button only in sortable headers', () => {
    renderTable({ onSortChange: vi.fn() });
    expect(within(header('Name')).getByRole('button', { name: 'Name' })).toBeInTheDocument();
    expect(within(header('Note')).queryByRole('button')).toBeNull();
  });

  it('renders plain headers when the table is not sortable', () => {
    renderTable();
    expect(within(header('Name')).queryByRole('button')).toBeNull();
  });

  it('sets aria-sort only on the sorted column', () => {
    renderTable({ sort: { key: 'minutes', direction: 'descending' }, onSortChange: vi.fn() });
    expect(header('Minutes')).toHaveAttribute('aria-sort', 'descending');
    expect(header('Name')).not.toHaveAttribute('aria-sort');
    expect(header('Note')).not.toHaveAttribute('aria-sort');
  });

  it.each([
    { sort: null, press: 'Name', want: { key: 'name', direction: 'ascending' } },
    {
      sort: { key: 'name', direction: 'ascending' } as SortState,
      press: 'Name',
      want: { key: 'name', direction: 'descending' },
    },
    {
      sort: { key: 'name', direction: 'descending' } as SortState,
      press: 'Minutes',
      want: { key: 'minutes', direction: 'ascending' },
    },
  ])('pressing $press from $sort.key asks for $want.direction', async ({ sort, press, want }) => {
    const onSortChange = vi.fn();
    renderTable({ sort, onSortChange });
    await userEvent.click(screen.getByRole('button', { name: press }));
    expect(onSortChange).toHaveBeenCalledWith(want);
  });

  it('sorts from the keyboard', async () => {
    const onSortChange = vi.fn();
    renderTable({ onSortChange });
    screen.getByRole('button', { name: 'Minutes' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onSortChange).toHaveBeenCalledWith({ key: 'minutes', direction: 'ascending' });
  });
});

describe('Table selection', () => {
  const selectAll = () => screen.getByRole('checkbox', { name: 'Select all rows' });
  const rowBox = (name: string) => screen.getByRole('checkbox', { name: `Select ${name}` });

  it('labels each row checkbox with the row name', () => {
    renderMaker(<SelectableTable />);
    expect(rowBox('Maya Ruiz')).not.toBeChecked();
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
  });

  it('goes none → indeterminate → all → none', async () => {
    renderMaker(<SelectableTable />);
    expect(selectAll()).not.toBeChecked();
    expect((selectAll() as HTMLInputElement).indeterminate).toBe(false);
    await userEvent.click(rowBox('Ari Chen'));
    expect((selectAll() as HTMLInputElement).indeterminate).toBe(true);
    await userEvent.click(selectAll());
    expect(selectAll()).toBeChecked();
    expect((selectAll() as HTMLInputElement).indeterminate).toBe(false);
    expect(rowBox('Maya Ruiz')).toBeChecked();
    await userEvent.click(selectAll());
    expect(screen.getAllByRole('checkbox').every((box) => !(box as HTMLInputElement).checked)).toBe(
      true,
    );
  });

  it('marks selected rows', async () => {
    renderMaker(<SelectableTable />);
    await userEvent.click(rowBox('Leo Park'));
    expect(bodyRows()[2]).toHaveAttribute('data-selected', 'true');
  });
});

describe('Table row activation', () => {
  it('leaves rows out of the tab order without onRowClick', () => {
    renderTable();
    expect(bodyRows()[0]).not.toHaveAttribute('tabindex');
  });

  it('activates a row by click, Enter and Space', async () => {
    const onRowClick = vi.fn();
    renderTable({ onRowClick });
    await userEvent.click(screen.getByText('Ari Chen'));
    expect(onRowClick).toHaveBeenLastCalledWith(ROWS[1]);
    bodyRows()[2]!.focus();
    await userEvent.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenLastCalledWith(ROWS[2]);
    bodyRows()[0]!.focus();
    await userEvent.keyboard(' ');
    expect(onRowClick).toHaveBeenLastCalledWith(ROWS[0]);
    expect(onRowClick).toHaveBeenCalledTimes(3);
  });

  it('leaves a row out when canClickRow says no: no tab stop, no activation', async () => {
    const onRowClick = vi.fn();
    renderTable({ onRowClick, canClickRow: (row) => row.id !== 'l2' });
    expect(bodyRows()[1]).not.toHaveAttribute('tabindex');
    await userEvent.click(screen.getByText('Ari Chen'));
    expect(onRowClick).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText('Leo Park'));
    expect(onRowClick).toHaveBeenCalledWith(ROWS[2]);
  });

  it('reaches rows with Tab', async () => {
    renderTable({ onRowClick: vi.fn() });
    await userEvent.tab();
    expect(bodyRows()[0]).toHaveFocus();
  });

  it('does not activate the row from its checkbox or actions', async () => {
    const onRowClick = vi.fn();
    const onAction = vi.fn();
    renderTable({
      onRowClick,
      selection: { selected: [], onChange: vi.fn() },
      rowActions: (r) => (
        <IconButton aria-label={`More actions for ${r.name}`} onClick={onAction}>
          <MoreIcon />
        </IconButton>
      ),
    });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Maya Ruiz' }));
    await userEvent.click(screen.getByRole('button', { name: 'More actions for Maya Ruiz' }));
    screen.getByRole('button', { name: 'More actions for Ari Chen' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('names the actions column for assistive tech', () => {
    renderTable({ rowActions: () => null });
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
  });
});

describe('Table states', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it('announces loading and shows skeleton rows matching the columns', () => {
    const { container } = renderTable({ loading: true, loadingRows: 4, rowActions: () => null });
    expect(screen.getByText('Loading Learners')).toHaveAttribute('role', 'status');
    act(() => vi.advanceTimersByTime(400));
    const skeleton = container.querySelector('[data-table-skeleton]') as HTMLElement;
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    const skeletonRows = skeleton.querySelectorAll('tbody tr');
    expect(skeletonRows).toHaveLength(4);
    expect(skeletonRows[0]!.querySelectorAll('td')).toHaveLength(COLUMNS.length + 1);
    expect(screen.queryByText('Maya Ruiz')).toBeNull();
  });

  it('shows the empty slot across every column', () => {
    renderTable({
      rows: [],
      empty: <p>No learners yet</p>,
      selection: { selected: [], onChange: vi.fn() },
    });
    const cell = screen.getByText('No learners yet').closest('td');
    expect(cell).toHaveAttribute('colspan', String(COLUMNS.length + 1));
  });

  it('falls back to a default empty state', () => {
    renderTable({ rows: [] });
    expect(screen.getByText('Nothing to show')).toBeInTheDocument();
  });

  it('shows the error with Retry instead of rows', async () => {
    const onRetry = vi.fn();
    renderTable({ error: { message: "Couldn't load learners.", onRetry } });
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load learners.");
    expect(screen.queryByText('Maya Ruiz')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('Table accessibility', () => {
  it.each([
    { name: 'sortable with selection and actions', props: {} },
    { name: 'empty', props: { rows: [] } },
    { name: 'error', props: { error: { message: 'Failed', onRetry: () => undefined } } },
  ])('$name has no serious axe violations', async ({ props }) => {
    const { container } = renderTable({
      sort: { key: 'name', direction: 'ascending' },
      onSortChange: () => undefined,
      onRowClick: () => undefined,
      selection: { selected: ['l2'], onChange: () => undefined },
      rowActions: (r) => (
        <IconButton aria-label={`More actions for ${r.name}`}>
          <MoreIcon />
        </IconButton>
      ),
      ...props,
    });
    expect(await seriousAxeViolations(container)).toEqual([]);
  });

  // Every table example through axe: about 3 s on a fast laptop, over the 5 s default on CI
  // (timed out on main, 3 Dec 2026).
  it(
    'examples sit in the Data group with no serious axe violations',
    async () => {
      expect(tableExamples.group).toBe('Data');
      expect(await auditExampleSet(tableExamples)).toEqual([]);
    },
    EXAMPLE_AUDIT_TIMEOUT_MS,
  );
});
