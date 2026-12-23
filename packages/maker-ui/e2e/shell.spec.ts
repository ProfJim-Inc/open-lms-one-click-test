import { expect, test } from '@playwright/test';
import { expectNoSeriousViolations } from './helpers/diagnostics';
import { expectTabContained, isScrollLocked } from './helpers/focus';
import { exampleCard, openGroup } from './helpers/playground';

test.beforeEach(async ({ page }) => {
  await openGroup(page, 'Shell');
});

test('phone drawer: focus on the current link, Tab contained, Escape returns focus', async ({
  page,
}) => {
  const card = exampleCard(page, 'AppShell', 'Phone bar and drawer');
  const open = card.getByRole('button', { name: 'Open menu' });
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(drawer.getByRole('link', { name: /^Sessions/ })).toBeFocused();
  await expect(drawer.getByRole('link', { name: /^Sessions/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(await isScrollLocked(page)).toBe(true);
  await expectNoSeriousViolations(page, '[role="dialog"]');
  await expectTabContained(page, drawer, 10);
  await expectTabContained(page, drawer, 10, 'Shift+Tab');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(open).toBeFocused();
  await expect.poll(() => isScrollLocked(page)).toBe(false);
});

test('the drawer close button also returns focus to the menu button', async ({ page }) => {
  const open = exampleCard(page, 'AppShell', 'Phone bar and drawer').getByRole('button', {
    name: 'Open menu',
  });
  await open.click();
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await drawer.getByRole('button', { name: 'Close menu' }).click();
  await expect(drawer).toBeHidden();
  await expect(open).toBeFocused();
});

test('account menu opens on the first item, and Escape returns focus', async ({ page }) => {
  const card = exampleCard(page, 'AppShell', 'Account menu in the account slot');
  const trigger = card.getByRole('button', { name: 'Sam Adeyemi Admin' });
  // A custom trigger names the menu, so it reads as the name and role.
  const menu = page.getByRole('menu', { name: 'Sam Adeyemi Admin' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(menu.getByRole('menuitem', { name: 'Profile' })).toBeFocused();
  await expect(menu.getByRole('menuitem', { name: 'Sign out' })).toBeVisible();
  await expectNoSeriousViolations(page, '[role="menu"]');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});
