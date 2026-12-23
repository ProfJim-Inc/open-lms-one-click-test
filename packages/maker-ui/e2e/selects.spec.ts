import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { expectNoSeriousViolations } from './helpers/diagnostics';
import { exampleCard, openGroup } from './helpers/playground';

test.beforeEach(async ({ page }) => {
  await openGroup(page, 'Selects');
});

test('Select: keyboard opens, typeahead and Enter choose, Escape closes', async ({ page }) => {
  const role = exampleCard(page, 'Select', 'Placeholder').getByRole('combobox', { name: 'Role' });
  const list = page.getByRole('listbox', { name: 'Role' });
  await role.focus();
  await page.keyboard.press('ArrowDown');
  await expect(role).toHaveAttribute('aria-expanded', 'true');
  await expect(list).toBeVisible();
  await expectNoSeriousViolations(page, '[role="listbox"]');
  await page.keyboard.type('sc');
  await page.keyboard.press('Enter');
  await expect(list).toBeHidden();
  await expect(role).toHaveText('School admin');
  await expect(role).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(role).toHaveText('School admin');
  await expect(role).toBeFocused();
});

const pages = (page: Page) => page.getByRole('navigation', { name: 'Result pages' });
const learners = (page: Page) => page.getByRole('listbox', { name: 'Learner' });

test('RemoteSearchSelect: pages with Next and Prev, and a new search resets to page 1', async ({
  page,
}) => {
  await exampleCard(page, 'RemoteSearchSelect', 'Paged results, known total')
    .getByRole('button', { name: /^Learner/ })
    .click();
  await expect(learners(page).getByRole('option').first()).toHaveText('Ava Adams');
  await expect(pages(page)).toContainText('Page 1 of 8');
  await pages(page).getByRole('button', { name: 'Next page' }).click();
  await expect(pages(page)).toContainText('Page 2 of 8');
  await expect(learners(page).getByRole('option').first()).toHaveText('Ava Brooks');
  await pages(page).getByRole('button', { name: 'Previous page' }).click();
  await expect(learners(page).getByRole('option').first()).toHaveText('Ava Adams');
  await pages(page).getByRole('button', { name: 'Next page' }).click();
  await expect(pages(page)).toContainText('Page 2 of 8');
  await page.getByRole('combobox', { name: 'Search learners' }).fill('ella');
  await expect(pages(page)).toContainText('Page 1 of 1');
  await expect(learners(page).getByRole('option')).toHaveCount(8);
});

test('RemoteSearchSelect: ArrowDown and Enter choose from the search field', async ({ page }) => {
  const card = exampleCard(page, 'RemoteSearchSelect', 'Paged results, known total');
  const trigger = card.getByRole('button', { name: /^Learner/ });
  await trigger.click();
  const search = page.getByRole('combobox', { name: 'Search learners' });
  await expect(search).toBeFocused();
  await search.fill('grace');
  await expect(learners(page).getByRole('option').first()).toHaveText('Grace Adams');
  await expectNoSeriousViolations(page, '[role="listbox"]');
  // The first match is highlighted on load, so ArrowDown moves to the second.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(learners(page)).toBeHidden();
  await expect(trigger).toHaveAccessibleName('Learner Grace Brooks');
  await expect(trigger).toBeFocused();
});

test('RemoteSearchSelect: error shows Retry; Escape from Retry refocuses the trigger', async ({
  page,
}) => {
  const trigger = exampleCard(page, 'RemoteSearchSelect', 'Error, then retry').getByRole('button', {
    name: /^Learner/,
  });
  await trigger.click();
  const alert = page.getByRole('alert').filter({ hasText: "Couldn't load results." });
  const retry = alert.getByRole('button', { name: 'Retry' });
  await expect(retry).toBeVisible();
  await retry.focus();
  await page.keyboard.press('Escape');
  await expect(alert).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('RemoteSearchSelect: Retry loads the results after a failure', async ({ page }) => {
  await exampleCard(page, 'RemoteSearchSelect', 'Error, then retry')
    .getByRole('button', { name: /^Learner/ })
    .click();
  await page.getByRole('alert').getByRole('button', { name: 'Retry' }).click();
  await expect(learners(page).getByRole('option').first()).toHaveText('Ava Adams');
});
