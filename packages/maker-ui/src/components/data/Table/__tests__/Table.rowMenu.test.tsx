import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { Menu } from '../../../overlays/Menu';
import { Table } from '../Table';
import { LearnersDemo } from '../Table.examples.demo';
import type { TableColumn } from '../Table.types';

interface Learner {
  id: string;
  name: string;
}

const ROWS: Learner[] = [
  { id: 'l1', name: 'Maya Ruiz' },
  { id: 'l2', name: 'Ari Chen' },
];

const COLUMNS: TableColumn<Learner>[] = [{ key: 'name', header: 'Name', cell: (r) => r.name }];

function setup() {
  const onRowClick = vi.fn();
  const onSelect = vi.fn();
  renderMaker(
    <Table
      caption="Learners"
      columns={COLUMNS}
      rows={ROWS}
      getRowId={(r) => r.id}
      onRowClick={onRowClick}
      rowActions={(r) => (
        <Menu
          label={`Actions for ${r.name}`}
          items={[
            { id: 'open', label: 'Open', onSelect: () => onSelect('open', r.id) },
            { id: 'rename', label: 'Rename', onSelect: () => onSelect('rename', r.id) },
            {
              id: 'archive',
              label: 'Archive',
              danger: true,
              onSelect: () => onSelect('archive', r.id),
            },
          ]}
        />
      )}
    />,
  );
  return { onRowClick, onSelect };
}

const trigger = (name: string) => screen.getByRole('button', { name: `Actions for ${name}` });

describe('Table row actions on the overlay Menu', () => {
  it('choosing an item by click runs it, never activates the row, and refocuses the trigger', async () => {
    const { onRowClick, onSelect } = setup();
    await userEvent.click(trigger('Maya Ruiz'));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
    expect(onSelect).toHaveBeenCalledWith('rename', 'l1');
    expect(onRowClick).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger('Maya Ruiz')).toHaveFocus());
  });

  it('choosing an item by keyboard never activates the row and refocuses the trigger', async () => {
    const { onRowClick, onSelect } = setup();
    trigger('Ari Chen').focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('menuitem', { name: 'Open' });
    await userEvent.keyboard('{ArrowUp}{Enter}');
    expect(onSelect).toHaveBeenCalledWith('archive', 'l2');
    expect(onRowClick).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger('Ari Chen')).toHaveFocus());
  });

  it('Escape closes the menu without activating the row', async () => {
    const { onRowClick } = setup();
    await userEvent.click(trigger('Maya Ruiz'));
    await screen.findByRole('menu');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(onRowClick).not.toHaveBeenCalled();
    expect(trigger('Maya Ruiz')).toHaveFocus();
  });

  it('the learners example chooses from the row Menu without opening the row', async () => {
    renderMaker(<LearnersDemo />);
    const first = screen.getAllByRole('button', { name: /^Actions for / })[0]!;
    await userEvent.click(first);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Archive' }));
    expect(screen.getByText(/selected · Archive /)).toBeInTheDocument();
    expect(screen.queryByText(/Opened /)).toBeNull();
    await waitFor(() => expect(first).toHaveFocus());
  });
});
