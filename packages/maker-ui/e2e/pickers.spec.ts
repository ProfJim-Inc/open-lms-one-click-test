import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { expectNoSeriousViolations } from './helpers/diagnostics';
import { expectTabContained } from './helpers/focus';
import { exampleCard, openGroup } from './helpers/playground';

const datesDialog = (page: Page) => page.getByRole('dialog', { name: 'Choose dates' });
const dateTrigger = (page: Page, title: string) =>
  exampleCard(page, 'DateRangePicker', title).getByRole('button', { name: /^Date range/ });
const day = (page: Page, name: string) => datesDialog(page).getByRole('gridcell', { name });

test.beforeEach(async ({ page }) => {
  await openGroup(page, 'Pickers');
});

test('DateRangePicker: opens on today, and the "Last 7 days" preset applies', async ({ page }) => {
  const trigger = dateTrigger(page, 'Empty');
  const preset = datesDialog(page).getByRole('button', { name: 'Last 7 days' });
  await trigger.click();
  await expect(day(page, 'Wednesday, 18 November 2026')).toBeFocused();
  await preset.click();
  await datesDialog(page).getByRole('button', { name: 'Apply' }).click();
  await expect(datesDialog(page)).toBeHidden();
  // Documented: a value equal to a preset's range reads as the preset's name, not its dates.
  await expect(trigger).toHaveAccessibleName('Date range Last 7 days');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(preset).toHaveAttribute('aria-pressed', 'true');
  await expect(datesDialog(page)).toContainText('12–18 Nov 2026 · 7 days');
});

test('DateRangePicker: the open dialog has no serious axe violations', async ({ page }) => {
  await dateTrigger(page, 'Empty').click();
  await expect(datesDialog(page)).toBeVisible();
  await expectNoSeriousViolations(page, '[role="dialog"]');
});

test('DateRangePicker: two days and Apply update the trigger, focus returns', async ({ page }) => {
  const trigger = dateTrigger(page, 'Empty');
  await trigger.click();
  await day(page, 'Monday, 2 November 2026').click();
  await day(page, 'Friday, 6 November 2026').click();
  await datesDialog(page).getByRole('button', { name: 'Apply' }).click();
  await expect(trigger).toHaveAccessibleName('Date range 2–6 Nov 2026');
  await expect(trigger).toBeFocused();
});

test('DateRangePicker: Cancel keeps the old value and returns focus', async ({ page }) => {
  const trigger = dateTrigger(page, 'Custom range');
  await trigger.click();
  await day(page, 'Monday, 2 November 2026').click();
  await day(page, 'Friday, 6 November 2026').click();
  await datesDialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(datesDialog(page)).toBeHidden();
  await expect(trigger).toHaveAccessibleName('Date range 1–14 Nov 2026');
  await expect(trigger).toBeFocused();
});

test('DateRangePicker: Escape closes and returns focus to the trigger', async ({ page }) => {
  const trigger = dateTrigger(page, 'Custom range');
  await trigger.click();
  await day(page, 'Monday, 2 November 2026').click();
  await page.keyboard.press('Escape');
  await expect(datesDialog(page)).toBeHidden();
  await expect(trigger).toHaveAccessibleName('Date range 1–14 Nov 2026');
  await expect(trigger).toBeFocused();
});

test('DateRangePicker: an outside click closes and keeps the old value', async ({ page }) => {
  const trigger = dateTrigger(page, 'Custom range');
  await trigger.click();
  await page.getByRole('heading', { level: 1, name: 'Pickers' }).click();
  await expect(datesDialog(page)).toBeHidden();
  await expect(trigger).toHaveAccessibleName('Date range 1–14 Nov 2026');
  // Documented: an outside click closes without moving focus back to the trigger.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test('DateRangePicker: Tab and Shift+Tab stay inside the dialog', async ({ page }) => {
  await dateTrigger(page, 'Custom range').click();
  await expectTabContained(page, datesDialog(page), 10);
  await expectTabContained(page, datesDialog(page), 10, 'Shift+Tab');
});

const hex = (page: Page, title: string) =>
  exampleCard(page, 'ColorPicker', title).getByRole('textbox', { name: 'Hex colour' });
const swatch = (page: Page, title: string, name: string) =>
  exampleCard(page, 'ColorPicker', title)
    .getByRole('radiogroup', { name: 'Theme colours' })
    .getByRole('radio', { name });

test('ColorPicker: a typed valid hex commits; an invalid one is flagged, then recovers', async ({
  page,
}) => {
  const field = hex(page, 'Shade, hue and hex');
  await field.fill('1a2b3c');
  await field.press('Enter');
  await expect(field).toHaveValue(/^#?1a2b3c$/i);
  await expect(field).not.toHaveAttribute('aria-invalid', 'true');
  await expect(swatch(page, 'Shade, hue and hex', 'Teal 600')).not.toBeChecked();
  await field.fill('zz12');
  await field.press('Enter');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('#10515a');
  await expect(field).not.toHaveAttribute('aria-invalid', 'true');
  await expect(swatch(page, 'Shade, hue and hex', 'Teal 600')).toBeChecked();
});

test('ColorPicker: arrows move through the swatches, wrapping, and pick as they go', async ({
  page,
}) => {
  const first = swatch(page, 'Shade, hue and hex', 'Teal 600');
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(swatch(page, 'Shade, hue and hex', 'Teal 300')).toBeChecked();
  await expect(swatch(page, 'Shade, hue and hex', 'Teal 300')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(swatch(page, 'Shade, hue and hex', 'White')).toBeChecked();
  await page.keyboard.press('Home');
  await expect(first).toBeChecked();
  await expect(hex(page, 'Shade, hue and hex')).toHaveValue(/^#?10515a$/i);
});

test('ColorPicker: disabled controls are inert', async ({ page }) => {
  const field = hex(page, 'Disabled');
  const gold = swatch(page, 'Disabled', 'Gold 500');
  await expect(field).toBeDisabled();
  await expect(gold).toBeDisabled();
  await gold.click({ force: true });
  await expect(gold).not.toBeChecked();
  await expect(swatch(page, 'Disabled', 'Teal 600')).toBeChecked();
  await expect(field).toHaveValue(/^#?10515a$/i);
});

const slider = (page: Page, title: string, name: 'Shade' | 'Hue') =>
  exampleCard(page, 'ColorPicker', title).getByRole('slider', { name });

test('ColorPicker: dragging the shade area and the hue rail repaints the hex', async ({ page }) => {
  const shade = slider(page, 'Shade, hue and hex', 'Shade');
  // Clear of the rounded corners, which do not take the pointer.
  await shade.hover({ position: { x: 200, y: 8 } });
  const box = await shade.boundingBox();
  if (!box) {
    throw new Error('shade area has no box');
  }
  await page.mouse.down();
  await page.mouse.move(box.x + 2, box.y + box.height + 40, { steps: 4 });
  await page.mouse.up();
  await expect(shade).toHaveAttribute('aria-valuetext', '#000000');
  await expect(hex(page, 'Shade, hue and hex')).toHaveValue('#000000');
  await expect(shade).toBeFocused();
  const hue = slider(page, 'Shade, hue and hex', 'Hue');
  await hue.focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(hue).toHaveAttribute('aria-valuenow', '207');
});

test('ColorPicker: arrows on the shade area step, and a typed hex moves the thumbs', async ({
  page,
}) => {
  const shade = slider(page, 'Shade, hue and hex', 'Shade');
  await shade.focus();
  await page.keyboard.press('Shift+ArrowUp');
  await expect(hex(page, 'Shade, hue and hex')).not.toHaveValue(/^#?10515a$/i);
  await hex(page, 'Shade, hue and hex').fill('#ff0000');
  await expect(slider(page, 'Shade, hue and hex', 'Hue')).toHaveAttribute('aria-valuenow', '0');
  await expect(shade).toHaveAttribute('aria-valuetext', '#FF0000');
});
