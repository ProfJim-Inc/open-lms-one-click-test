import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { expectNoSeriousViolations } from './helpers/diagnostics';
import { exampleCard, openGroup } from './helpers/playground';

const demo = (page: Page) => exampleCard(page, 'Table', 'Sort, select, row actions and pager');
const table = (page: Page) => demo(page).getByRole('table', { name: 'Learners' });
const header = (page: Page, name: string) => table(page).getByRole('columnheader', { name });
const result = (page: Page) => demo(page).getByRole('status').filter({ hasText: 'selected' });

test.beforeEach(async ({ page }) => {
  await openGroup(page, 'Data');
});

test('sorting toggles aria-sort, and only the sorted header carries it', async ({ page }) => {
  await expect(header(page, 'Learner')).toHaveAttribute('aria-sort', 'ascending');
  await header(page, 'Learner').getByRole('button', { name: 'Learner' }).click();
  await expect(header(page, 'Learner')).toHaveAttribute('aria-sort', 'descending');
  await header(page, 'School').getByRole('button', { name: 'School' }).click();
  await expect(header(page, 'School')).toHaveAttribute('aria-sort', 'ascending');
  await expect(header(page, 'Learner')).not.toHaveAttribute('aria-sort', /.+/);
});

test('select-all goes indeterminate with one row, then selects the page', async ({ page }) => {
  const selectAll = table(page).getByRole('checkbox', { name: 'Select all rows' });
  const rows = table(page).getByRole('checkbox', { name: /^Select (?!all)/ });
  await rows.first().check();
  await expect(selectAll).toBeChecked({ indeterminate: true });
  await expect(result(page)).toContainText('1 selected');
  await selectAll.click();
  await expect(selectAll).toBeChecked();
  const count = await rows.count();
  expect(count).toBeGreaterThanOrEqual(10);
  for (let index = 0; index < count; index += 1) {
    await expect(rows.nth(index)).toBeChecked();
  }
  await expect(result(page)).toContainText(`${count} selected`);
});

test('the row menu "Rename" does not activate the row; focus returns to its button', async ({
  page,
}) => {
  const button = table(page).getByRole('button', { name: 'Actions for Ari Chen' });
  await button.click();
  const menu = page.getByRole('menu', { name: 'Actions for Ari Chen' });
  await expect(menu).toBeVisible();
  await expectNoSeriousViolations(page, '[role="menu"]');
  await menu.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(menu).toBeHidden();
  await expect(result(page)).toContainText('Rename Ari Chen');
  await expect(result(page)).not.toContainText('Opened');
  await expect(button).toBeFocused();
});

test('the scroll region is a focusable region named by the caption', async ({ page }) => {
  const region = demo(page).getByRole('region', { name: 'Learners' });
  await expect(region).toBeVisible();
  await region.focus();
  await expect(region).toBeFocused();
  await expect(region).toHaveAttribute('tabindex', '0');
});
