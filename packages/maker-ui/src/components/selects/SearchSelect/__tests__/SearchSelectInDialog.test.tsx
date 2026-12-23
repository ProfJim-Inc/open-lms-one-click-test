import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { Dialog } from '../../../overlays/Dialog';
import { SearchSelect } from '../SearchSelect';

const OPTIONS = [
  { value: 'top', label: 'Top level' },
  { value: 'a', label: 'Summaries' },
  { value: 'b', label: 'Summaries / Homework help' },
];

function MoveDialog({ onClose }: { onClose: () => void }) {
  const [value, setValue] = useState('top');
  return (
    <Dialog open title="Move folder" onClose={onClose}>
      <SearchSelect
        label="Move to"
        options={OPTIONS}
        value={value}
        onChange={setValue}
        searchLabel="Search folders"
      />
    </Dialog>
  );
}

describe('SearchSelect inside a Dialog', () => {
  it('keeps focus in its search field and picks a filtered option', async () => {
    const user = userEvent.setup();
    renderMaker(<MoveDialog onClose={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /^Move to/ }));
    const search = screen.getByRole('combobox', { name: 'Search folders' });
    expect(search).toHaveFocus();
    await user.type(search, 'homework');
    await user.click(screen.getByRole('option', { name: 'Summaries / Homework help' }));
    expect(screen.getByRole('button', { name: /^Move to/ })).toHaveTextContent(
      'Summaries / Homework help',
    );
  });

  it('closes on Escape without closing the dialog', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderMaker(<MoveDialog onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: /^Move to/ }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Move folder' })).toBeInTheDocument();
  });
});
