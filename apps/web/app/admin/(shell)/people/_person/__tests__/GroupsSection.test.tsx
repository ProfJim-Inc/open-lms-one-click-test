import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { GroupsSection } from '../GroupsSection';

const BOOKS = { id: 'g1', name: 'Book club', how: 'Added by hand' };
const card = () => within(screen.getByRole('region', { name: 'Groups' }));

afterEach(cleanup);

describe('the groups on a person\u2019s page', () => {
  it('are links to each group, with how the person is in it', () => {
    renderInTheme(<GroupsSection view={{ kind: 'in', groups: [BOOKS], more: false }} />);
    const item = within(card().getByRole('list', { name: 'Groups' })).getByRole('listitem');
    expect(item.textContent).toBe('Book clubAdded by hand');
    expect(card().getByRole('link', { name: 'Book club' }).getAttribute('href')).toBe(
      '/admin/people/groups/g1',
    );
    expect(card().queryByText(/There are more/)).toBeNull();
  });

  it('says so when there are none, when there are more, and when they could not be read', () => {
    const { rerender } = renderInTheme(
      <GroupsSection view={{ kind: 'in', groups: [], more: false }} />,
    );
    expect(card().getByText('Not in any group.')).toBeTruthy();
    rerender(<GroupsSection view={{ kind: 'in', groups: [BOOKS], more: true }} />);
    expect(card().getByText(/There are more/)).toBeTruthy();
    rerender(<GroupsSection view={{ kind: 'problem' }} />);
    expect(card().getByRole('status').textContent).toMatch(/could not be loaded/);
  });
});
