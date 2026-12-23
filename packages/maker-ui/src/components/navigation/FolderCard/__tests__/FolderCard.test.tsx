import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Menu } from '../../../overlays/Menu';
import { FolderCard, FolderGrid } from '../FolderCard';
import { folderCardExamples } from '../FolderCard.examples';

afterEach(() => vi.restoreAllMocks());

function renderCard(onOpen = vi.fn(), onEdit = vi.fn()) {
  const items = [{ id: 'edit', label: 'Edit folder', onSelect: onEdit }];
  renderMaker(
    <FolderGrid aria-label="Subfolders">
      <FolderCard
        name="Homework help"
        onOpen={onOpen}
        actions={<Menu label="Actions for folder Homework help" items={items} />}
      />
    </FolderGrid>,
  );
  return { onOpen, onEdit };
}

describe('FolderCard', () => {
  it('is a list item whose button, named by the folder, opens it', async () => {
    const { onOpen } = renderCard();
    expect(screen.getByRole('list', { name: 'Subfolders' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Homework help' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('keeps the actions menu independent of opening', async () => {
    const { onOpen, onEdit } = renderCard();
    await userEvent.click(screen.getByRole('button', { name: 'Actions for folder Homework help' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit folder' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('opens from the keyboard', async () => {
    const { onOpen } = renderCard();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('shows the full name in a tooltip only when it is cut', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    renderCard();
    await userEvent.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Homework help');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(folderCardExamples)).toEqual([]);
  });
});
