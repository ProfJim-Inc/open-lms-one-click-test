import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { renderMaker } from '../../../../test/render';
import { stubViewport } from '../../../../test/viewport';
import { ShellAccount } from '../../ShellAccount';
import { AppShell } from '../AppShell';
import { EXAMPLE_NAV } from '../appShellExampleData';

function renderPhone() {
  stubViewport(375);
  return renderMaker(
    <AppShell
      nav={EXAMPLE_NAV}
      activeKey="people"
      brand={<a href="#home">Brand</a>}
      title="People"
      search={<input aria-label="Search" />}
      account={<ShellAccount name="Sam Adeyemi" role="Admin" />}
    >
      <p>Page body</p>
    </AppShell>,
  );
}

const menuButton = () => screen.getByRole('button', { name: 'Open menu' });
const drawer = () => screen.queryByRole('dialog', { name: 'Menu' });

async function openDrawer() {
  const user = userEvent.setup();
  await user.click(menuButton());
  return user;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.style.overflow = '';
});

describe('AppShell phone drawer', () => {
  it('starts closed: a teal bar with the menu button and no inline nav', () => {
    renderPhone();
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    expect(drawer()).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(within(screen.getByRole('banner')).getByText('People')).toBeInTheDocument();
  });

  it('moves search out of the bar into the row below it', () => {
    renderPhone();
    const search = screen.getByRole('textbox', { name: 'Search' });
    expect(within(screen.getByRole('banner')).queryByRole('textbox')).toBeNull();
    expect(search).toBeInTheDocument();
  });

  it('opens a modal dialog with the nav and focuses the current page', async () => {
    renderPhone();
    await openDrawer();
    const dialog = drawer() as HTMLElement;
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(menuButton()).toHaveAttribute('aria-expanded', 'true');
    expect(menuButton()).toHaveAttribute('aria-controls', dialog.id);
    const nav = within(dialog).getByRole('navigation', { name: 'Primary' });
    expect(nav).toHaveAttribute('data-layout', 'full');
    expect(within(nav).getByRole('link', { name: 'People' })).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('closes on Escape and returns focus to the menu button', async () => {
    renderPhone();
    const user = await openDrawer();
    await user.keyboard('{Escape}');
    expect(drawer()).toBeNull();
    expect(menuButton()).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('closes on a scrim press and returns focus', async () => {
    const { baseElement } = renderPhone();
    const user = await openDrawer();
    await user.click(baseElement.querySelector('[data-drawer-scrim]') as HTMLElement);
    expect(drawer()).toBeNull();
    expect(menuButton()).toHaveFocus();
  });

  it('closes from its close button and returns focus', async () => {
    renderPhone();
    const user = await openDrawer();
    await user.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(drawer()).toBeNull();
    expect(menuButton()).toHaveFocus();
  });

  it('keeps Tab inside the drawer', async () => {
    renderPhone();
    const user = await openDrawer();
    const dialog = drawer() as HTMLElement;
    const links = within(dialog).getAllByRole('link');
    (links[links.length - 1] as HTMLElement).focus();
    await user.tab();
    expect(within(dialog).getByRole('link', { name: 'Brand' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(links[links.length - 1]).toHaveFocus();
  });

  it('closes when a destination is followed', async () => {
    renderPhone();
    const user = await openDrawer();
    await user.click(within(drawer() as HTMLElement).getByRole('link', { name: 'Overview' }));
    expect(drawer()).toBeNull();
  });

  it('shows only the avatar in the bar, keeping the name for assistive tech', () => {
    renderPhone();
    const name = within(screen.getByRole('banner')).getByText('Sam Adeyemi');
    expect(name.parentElement).toHaveStyle({ position: 'absolute', width: '1px' });
  });

  it('stays closed after a trip through a wider layout', async () => {
    const { rerender } = renderPhone();
    await openDrawer();
    const shell = () => (
      <AppShell nav={EXAMPLE_NAV} activeKey="people">
        <p>Page body</p>
      </AppShell>
    );
    stubViewport(1366);
    rerender(shell());
    expect(drawer()).toBeNull();
    stubViewport(375);
    rerender(shell());
    expect(drawer()).toBeNull();
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    expect(document.body.style.overflow).toBe('');
  });

  it('has no serious axe violations while open', async () => {
    const { baseElement } = renderPhone();
    await openDrawer();
    expect(await seriousAxeViolations(baseElement)).toEqual([]);
  });
});
