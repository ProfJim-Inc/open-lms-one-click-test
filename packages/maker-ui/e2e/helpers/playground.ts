import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/** Opens the playground on one group and waits for its page title. */
export async function openGroup(page: Page, group: string): Promise<void> {
  await page.goto(`/#${group}`);
  await expect(page.getByRole('heading', { level: 1, name: group, exact: true })).toBeVisible();
}

/** The section of one component's example set, found by its h2. */
export function exampleSet(page: Page, component: string): Locator {
  return page.getByRole('region', { name: component, exact: true });
}

/** One example card, found by its h3 title inside the component's set. */
export function exampleCard(page: Page, component: string, title: string): Locator {
  return exampleSet(page, component)
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { level: 3, name: title, exact: true }) });
}

/** The playground's nav buttons, one per group. */
export function navButtons(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Sections' }).getByRole('button');
}

/** Group names read from the nav, without their "(count)" suffix. */
export async function groupNames(page: Page): Promise<string[]> {
  const labels = await navButtons(page).allInnerTexts();
  return labels.map((label) => label.replace(/\s*\(\d+\)$/, '').trim());
}
