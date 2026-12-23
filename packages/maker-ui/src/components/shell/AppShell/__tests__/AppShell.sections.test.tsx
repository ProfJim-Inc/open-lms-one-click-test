import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { renderMaker } from '../../../../test/render';
import { AppShell } from '../AppShell';
import type { ShellLayout, ShellNavGroup } from '../AppShell.types';

const stay = (event: { preventDefault: () => void }) => event.preventDefault();
const page = (key: string, label: string, description?: string) => ({
  key,
  label,
  href: `#${key}`,
  icon: null,
  description,
  onClick: stay,
});

const NAV: readonly ShellNavGroup[] = [
  { key: 'main', items: [page('overview', 'Overview')] },
  {
    key: 'manage',
    items: [
      {
        key: 'settings',
        label: 'Settings',
        icon: null,
        items: [
          page('themes', 'Themes', 'Looks and web addresses'),
          page('access', 'Admins and access', 'Who can sign in here'),
        ],
      },
    ],
  },
];

function renderShell(layout: ShellLayout, activeKey = 'overview') {
  return renderMaker(
    <AppShell nav={NAV} navMode={layout} activeKey={activeKey}>
      <button type="button">Page action</button>
    </AppShell>,
  );
}

const trigger = () => screen.getByRole('button', { name: 'Settings' });
const flyout = () => screen.queryByRole('region', { name: 'Settings' });

describe('AppShell section in the rail', () => {
  it('opens a flyout beside the rail with every page and its description', async () => {
    renderShell('rail');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(flyout()).toBeNull();
    await userEvent.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    const panel = within(flyout() as HTMLElement);
    expect(panel.getByRole('link', { name: /Themes/ })).toHaveAccessibleDescription(
      'Looks and web addresses',
    );
    expect(panel.getByRole('link', { name: /Admins and access/ })).toBeInTheDocument();
  });

  it('moves focus to the current page, else the first page', async () => {
    renderShell('rail', 'access');
    await userEvent.click(trigger());
    expect(screen.getByRole('link', { name: /Admins and access/ })).toHaveFocus();
    expect(screen.getByRole('link', { name: /Admins and access/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('marks the section trigger while one of its pages is current', () => {
    renderShell('rail', 'themes');
    expect(trigger()).toHaveAttribute('data-active', 'true');
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    renderShell('rail');
    await userEvent.click(trigger());
    await userEvent.keyboard('{Escape}');
    expect(flyout()).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('closes from its close button, focus back on the trigger', async () => {
    renderShell('rail');
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(flyout()).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('closes when the pointer goes down outside it', async () => {
    renderShell('rail');
    await userEvent.click(trigger());
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Page action' }));
    expect(flyout()).toBeNull();
  });

  it('closes after a page is chosen, and toggles from the trigger', async () => {
    renderShell('rail');
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole('link', { name: /Themes/ }));
    expect(flyout()).toBeNull();
    await userEvent.click(trigger());
    await userEvent.click(trigger());
    expect(flyout()).toBeNull();
  });

  it('has no serious axe issues while open', async () => {
    const { container } = renderShell('rail', 'themes');
    await userEvent.click(trigger());
    expect(await seriousAxeViolations(container)).toEqual([]);
  });
});

describe('AppShell section in the full sidebar', () => {
  it('lists its pages under the row, open while one of them is current', () => {
    renderShell('full', 'access');
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Admins and access' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(flyout()).toBeNull();
  });

  it('starts closed elsewhere and toggles in place', async () => {
    renderShell('full');
    expect(screen.queryByRole('link', { name: 'Themes' })).toBeNull();
    await userEvent.click(trigger());
    expect(screen.getByRole('link', { name: 'Themes' })).toBeVisible();
    await userEvent.click(trigger());
    expect(screen.queryByRole('link', { name: 'Themes' })).toBeNull();
  });
});
