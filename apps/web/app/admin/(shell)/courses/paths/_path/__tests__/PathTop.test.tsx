import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { aPath } from '../../../../../../../test/learning-paths';
import { renderInTheme } from '../../../../../../../test/render';
import { PathTop } from '../PathTop';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../../_actions/actions', () => ({ deletePathAction: vi.fn(), savePathAction: vi.fn() }));

afterEach(cleanup);

const openMenu = async (isGiven: boolean) => {
  renderInTheme(
    <PathTop path={aPath()} isGiven={isGiven} canAssign>
      <nav aria-label="Breadcrumbs" />
    </PathTop>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Actions for this path' }));
};

it('keeps the menu last in the top row, after the breadcrumbs', () => {
  renderInTheme(
    <PathTop path={aPath()} isGiven={false} canAssign>
      <nav aria-label="Breadcrumbs" />
    </PathTop>,
  );
  const row = screen.getByRole('navigation', { name: 'Breadcrumbs' }).parentElement;
  const menu = screen.getByRole('button', { name: 'Actions for this path' });
  expect(row?.lastElementChild?.contains(menu)).toBe(true);
});

it('offers to delete a path that nobody has', async () => {
  await openMenu(false);
  const item = screen.getByRole('menuitem', { name: 'Delete path' });
  expect(item.getAttribute('aria-disabled')).toBeNull();
});

it('keeps Delete path in the menu of a path somebody has, saying why it cannot be used', async () => {
  await openMenu(true);
  const item = screen.getByRole('menuitem', { name: 'Delete path Take it from everyone first.' });
  expect(item.getAttribute('aria-disabled')).toBe('true');
});

it('edits the details from the menu', async () => {
  await openMenu(false);
  await userEvent.click(screen.getByRole('menuitem', { name: 'Edit details' }));
  expect(screen.getByRole('dialog', { name: 'Edit details' })).toBeTruthy();
});
