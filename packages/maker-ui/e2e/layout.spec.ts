import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { collectErrors, horizontalOverflow } from './helpers/diagnostics';
import { exampleCard, groupNames, navButtons, openGroup } from './helpers/playground';

// Every design-system group in the playground nav, today 11.
const MIN_GROUPS = 11;

test('every group renders without page-level horizontal overflow or console errors', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/');
  const groups = await groupNames(page);
  expect(groups.length).toBeGreaterThanOrEqual(MIN_GROUPS);
  const overflow: Record<string, number> = {};
  for (const [index, group] of groups.entries()) {
    await navButtons(page).nth(index).click();
    await expect(page.getByRole('heading', { level: 1, name: group, exact: true })).toBeVisible();
    await expect(navButtons(page).nth(index)).toHaveAttribute('aria-current', 'page');
    await page.evaluate(() => document.fonts.ready);
    overflow[group] = await horizontalOverflow(page);
  }
  const widest = Math.max(...Object.values(overflow));
  test
    .info()
    .annotations.push(
      { type: 'metric', description: `groups=${groups.length}` },
      { type: 'metric', description: `maxOverflowPx=${widest}` },
      { type: 'metric', description: `consoleErrors=${errors.length}` },
    );
  expect(overflow, 'page-level horizontal overflow per group (px)').toEqual(
    Object.fromEntries(groups.map((group) => [group, 0])),
  );
  expect(errors, 'console errors and page errors').toEqual([]);
});

interface Edges {
  top: number;
  right: number;
  bottom: number;
}

const edges = (target: Locator): Promise<Edges> =>
  target.evaluate((element) => {
    const { top, right, bottom } = element.getBoundingClientRect();
    return { top, right, bottom };
  });

test('PageHeader: on a phone the actions get their own row and the last one fills it', async ({
  page,
}) => {
  await openGroup(page, 'Layout');
  await page.setViewportSize({ width: 390, height: 844 });
  const card = exampleCard(page, 'PageHeader', 'Breadcrumbs and actions');
  const main = card.getByRole('button').last();
  const heading = await edges(card.getByRole('heading', { level: 1 }));
  const action = await edges(main);
  expect(action.top, 'under the heading').toBeGreaterThan(heading.bottom);
  expect(action.bottom - action.top).toBeGreaterThanOrEqual(52);
  expect(action.right).toBeCloseTo((await edges(main.locator('..'))).right, 0);
  await expect(main).toHaveCSS('font-size', '16px');
});
