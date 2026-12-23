import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { renderMaker } from '../../../../test/render';
import { stubViewport } from '../../../../test/viewport';
import { Menu } from '../../../overlays/Menu';
import { AccountMenu } from '../accountMenuExample';
import { AppShell } from '../AppShell';
import { EXAMPLE_NAV } from '../appShellExampleData';

function renderWithAccountMenu(onSignOut = vi.fn()) {
  const items = [
    { id: 'profile', label: 'Profile' },
    { id: 'settings', label: 'Settings' },
    { kind: 'divider' as const, id: 'd1' },
    { id: 'sign-out', label: 'Sign out', danger: true, onSelect: onSignOut },
  ];
  renderMaker(
    <AppShell nav={EXAMPLE_NAV} navMode="full" account={<AccountMenu items={items} />}>
      <p>Body</p>
    </AppShell>,
  );
  return onSignOut;
}

const trigger = () => screen.getByRole('button', { name: /Sam Adeyemi/ });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AppShell account menu', () => {
  it('is a menu button in the banner showing avatar, name and role', () => {
    renderWithAccountMenu();
    const button = within(screen.getByRole('banner')).getByRole('button', { name: /Sam Adeyemi/ });
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(within(button).getByText('Admin')).toBeVisible();
  });

  it('opens on the first item and returns focus to the trigger on Escape', async () => {
    const user = userEvent.setup();
    renderWithAccountMenu();
    await user.click(trigger());
    const menu = screen.getByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual(['Profile', 'Settings', 'Sign out']);
    expect(screen.getByRole('menuitem', { name: 'Profile' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('runs Sign out and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    const onSignOut = renderWithAccountMenu();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(trigger()).toHaveFocus();
  });

  it('has no serious axe violations while open', async () => {
    const user = userEvent.setup();
    renderWithAccountMenu();
    await user.click(trigger());
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });
});

describe('AppShell drawer layering', () => {
  it('a menu opened inside the drawer closes first on Escape', async () => {
    stubViewport(375);
    const user = userEvent.setup();
    const brand = <Menu label="Switch school" items={[{ id: 'a', label: 'Riverside' }]} />;
    renderMaker(
      <AppShell nav={EXAMPLE_NAV} brand={brand}>
        <p>Body</p>
      </AppShell>,
    );
    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const dialog = screen.getByRole('dialog', { name: 'Menu' });
    await user.click(within(dialog).getByRole('button', { name: 'Switch school' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus();
  });
});
