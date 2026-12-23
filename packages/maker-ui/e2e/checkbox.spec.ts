import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { exampleCard, openGroup } from './helpers/playground';

const rows = (page: Page) => exampleCard(page, 'Checkbox', 'Rows of a list').getByRole('listitem');
const fill = (row: Locator) =>
  row.locator('label').evaluate((label) => getComputedStyle(label).backgroundColor);

test('a click on the empty right side of a row ticks it', async ({ page }) => {
  await openGroup(page, 'Inputs');
  const row = rows(page).first();
  const box = row.getByRole('checkbox', { name: 'Price talk' });
  const { width, height } = (await row.boundingBox()) ?? { width: 0, height: 0 };
  await row.click({ position: { x: width - 4, y: height / 2 } });
  await expect(box).toBeChecked();
  await row.click({ position: { x: width - 4, y: 4 } });
  await expect(box).not.toBeChecked();
});

test('a ticked row is tinted, and a disabled row takes no hover', async ({ page }) => {
  await openGroup(page, 'Inputs');
  const [open, ticked, locked] = await rows(page).all();
  expect(await fill(ticked!)).toBe('rgb(237, 243, 242)');
  expect(await fill(open!)).toBe('rgba(0, 0, 0, 0)');
  const before = await fill(locked!);
  await locked!.hover();
  expect(await fill(locked!)).toBe(before);
  await locked!.click();
  await expect(locked!.getByRole('checkbox')).toBeChecked();
});
