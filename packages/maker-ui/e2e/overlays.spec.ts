import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { expectNoSeriousViolations } from './helpers/diagnostics';
import { isScrollLocked } from './helpers/focus';
import { exampleCard, openGroup } from './helpers/playground';

test.beforeEach(async ({ page }) => {
  await openGroup(page, 'Overlays');
});

test('ConfirmDialog: Cancel focused, Tab wraps, Escape closes, scroll lock on and off', async ({
  page,
}) => {
  const trigger = exampleCard(page, 'ConfirmDialog', 'Danger: archive').getByRole('button');
  const dialog = page.getByRole('alertdialog', { name: 'Archive Riverside Middle?' });
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  expect(await isScrollLocked(page)).toBe(false);
  await trigger.click();
  await expect(cancel).toBeFocused();
  expect(await isScrollLocked(page)).toBe(true);
  await expectNoSeriousViolations(page, '[role="alertdialog"]');
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Archive school' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Archive school' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect.poll(() => isScrollLocked(page)).toBe(false);
});

test('Menu: arrows skip disabled and wrap, Escape and a choice return focus', async ({ page }) => {
  const card = exampleCard(page, 'Menu', 'Row actions with header');
  const trigger = card.getByRole('button', { name: 'Actions for Riverside Middle' });
  const menu = page.getByRole('menu', { name: 'Actions for Riverside Middle' });
  const item = (name: string) => menu.getByRole('menuitem', { name });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(item('Open school')).toBeFocused();
  await expectNoSeriousViolations(page, '[role="menu"]');
  await page.keyboard.press('ArrowDown');
  await expect(item('Rename')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(item('Archive school')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(item('Open school')).toBeFocused();
  await page.keyboard.press('End');
  await expect(item('Archive school')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(card).toContainText('Chose: Rename');
  await expect(trigger).toBeFocused();
});

test('Menu: a click-opened menu shows no row as hovered until the arrow keys move', async ({
  page,
}) => {
  const card = exampleCard(page, 'Menu', 'Row actions with header');
  const menu = page.getByRole('menu', { name: 'Actions for Riverside Middle' });
  const item = (name: string) => menu.getByRole('menuitem', { name });
  const background = (name: string) =>
    item(name).evaluate((node) => getComputedStyle(node).backgroundColor);
  await card.getByRole('button', { name: 'Actions for Riverside Middle' }).click();
  await expect(item('Open school')).toBeFocused();
  await expect(menu).not.toHaveAttribute('data-keyboard');
  // Pointer away from the rows, so only focus (not :hover) could paint a row.
  await page.mouse.move(0, 0);
  const rest = await background('Rename');
  expect(await background('Open school')).toBe(rest);
  await page.keyboard.press('ArrowDown');
  await expect(menu).toHaveAttribute('data-keyboard', 'true');
  await expect(item('Rename')).toBeFocused();
  await expect.poll(() => background('Rename')).not.toBe(rest);
});

test('Toast: three toasts stack, and the error sits in an alert region', async ({ page }) => {
  const card = exampleCard(page, 'Toast', 'Saved, failed and undo (stack of 3)');
  await card.getByRole('button', { name: 'Saved' }).click();
  await card.getByRole('button', { name: 'Failed with retry' }).click();
  await card.getByRole('button', { name: 'Archived with undo' }).click();
  const status = page.getByRole('status');
  const alert = page.getByRole('alert');
  await expect(status).toContainText('Prompt saved.');
  await expect(status).toContainText('School archived.');
  await expect(status.getByRole('button', { name: 'Undo' })).toBeVisible();
  await expect(alert).toContainText("Couldn't save. Check your connection.");
  await expect(alert.getByRole('button', { name: 'Retry' })).toBeVisible();
  await expect(status).not.toContainText("Couldn't save.");
});

test('Dialog: a full-screen sheet on phone, a centred card on desktop', async ({ page }) => {
  const trigger = exampleCard(page, 'Dialog', 'Form with busy save').getByRole('button');
  const dialog = page.getByRole('dialog', { name: 'Rename school' });
  await trigger.click();
  await expect(dialog.getByRole('textbox', { name: 'School name' })).toBeVisible();
  await expectNoSeriousViolations(page, '[role="dialog"]');
  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  const fillsViewport = async (): Promise<boolean> => {
    const box = await dialog.boundingBox();
    return box?.width === viewport.width && box.height === viewport.height;
  };
  // Below the 560px breakpoint the dialog becomes a sheet; poll so the open transition settles.
  await expect.poll(fillsViewport).toBe(viewport.width < 560);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

const PHONE = { width: 390, height: 844 };
const PHONE_SIDEWAYS = { width: 844, height: 390 };
const TABLET = { width: 768, height: 1024 };

const middle = (target: Locator): Promise<number> =>
  target.evaluate((element) => {
    const { top, height } = element.getBoundingClientRect();
    return top + height / 2;
  });

test('Dialog on a phone held sideways: title and buttons share one row, and Tab stays inside', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await exampleCard(page, 'Dialog', 'Form with busy save').getByRole('button').click();
  const dialog = page.getByRole('dialog', { name: 'Rename school' });
  const name = dialog.getByRole('textbox', { name: 'School name' });
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  const save = dialog.getByRole('button', { name: 'Save' });
  await name.fill('Hillside');
  await expect(save).toBeInViewport({ ratio: 1 });
  await expect(save).toHaveCSS('font-size', '16px');
  await expect(cancel).toHaveCSS('font-size', '16px');

  const close = dialog.getByRole('button', { name: 'Close' });
  const heading = dialog.getByRole('heading', { name: 'Rename school' });
  expect(
    Math.abs((await middle(close)) - (await middle(heading))),
    'close is level with the title',
  ).toBeLessThan(2);

  await page.setViewportSize(PHONE_SIDEWAYS);
  await expect(name).toHaveValue('Hillside');
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeHidden();
  const title = await dialog.getByRole('heading', { name: 'Rename school' }).boundingBox();
  const main = await save.boundingBox();
  const field = await name.boundingBox();
  expect(main?.y ?? 999, 'buttons are in the title row').toBeLessThan(56);
  expect(title?.y ?? 999).toBeLessThan(56);
  expect(field?.y ?? 0, 'fields are under them').toBeGreaterThan((main?.y ?? 0) + 40);
  await save.focus();
  await page.keyboard.press('Tab');
  await expect(name).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(save).toBeFocused();
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await expectNoSeriousViolations(page, '[role="dialog"]');
});

test('ConfirmDialog: a sheet on a phone with the action on top, a 440px card when wider', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await exampleCard(page, 'ConfirmDialog', 'Danger: archive').getByRole('button').click();
  const dialog = page.getByRole('alertdialog');
  const action = dialog.getByRole('button', { name: 'Archive school' });
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  const bottomGap = async (): Promise<number> => {
    const box = await dialog.boundingBox();
    return Math.round(PHONE.height - ((box?.y ?? 0) + (box?.height ?? 0)));
  };
  await expect.poll(bottomGap).toBe(0);
  const top = await action.boundingBox();
  const under = await cancel.boundingBox();
  expect(top?.y ?? 0).toBeLessThan(under?.y ?? 0);
  expect(top?.height ?? 0).toBeGreaterThanOrEqual(52);
  expect(top?.width).toBe(under?.width);
  for (const size of [PHONE_SIDEWAYS, TABLET]) {
    await page.setViewportSize(size);
    await expect.poll(async () => (await dialog.boundingBox())?.width).toBe(440);
    await expect(action).toBeInViewport({ ratio: 1 });
  }
});
