import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import {
  collectErrors,
  expectNoSeriousViolations,
  horizontalOverflow,
} from './helpers/diagnostics';
import { exampleCard, openGroup } from './helpers/playground';

const NARROW = 'Scrolls when narrow';
const LATER = 'Narrow with a later tab selected';
const FITS = 'Status filter';
const ARROW_SIDE = 32;

const card = (page: Page, title: string) => exampleCard(page, 'SegmentedTabs', title);
const back = (scope: Locator) => scope.getByRole('button', { name: 'Scroll tabs back' });
const forward = (scope: Locator) => scope.getByRole('button', { name: 'Scroll tabs forward' });

/** Where the row and its first pill sit inside their card, to prove an arrow appearing moves neither. */
const rowBox = (scope: Locator) =>
  scope.evaluate((article) => {
    const origin = article.getBoundingClientRect();
    const list = article.querySelector('[role="tablist"]') as HTMLElement;
    const { top, left, width, height } = list.getBoundingClientRect();
    const pill = (list.children[0] as HTMLElement).getBoundingClientRect();
    return {
      top: top - origin.top,
      left: left - origin.left,
      width,
      height,
      firstPillTop: pill.top - origin.top,
    };
  });

/** The arrow's size, and how far its middle sits from the middle of the row it lies over. */
const arrowFit = (arrow: Locator) =>
  arrow.evaluate((button) => {
    const box = button.getBoundingClientRect();
    const row = (button.parentElement as HTMLElement).getBoundingClientRect();
    const offCentre = Math.round(box.top + box.height / 2 - (row.top + row.height / 2));
    return { width: box.width, height: box.height, offCentre };
  });

/** Whether the pill is fully inside the row and clear of the ends an arrow covers. */
const clearOfArrows = (pill: Locator, zone: number) =>
  pill.evaluate((node, inset) => {
    const row = (node.parentElement as HTMLElement).getBoundingClientRect();
    const box = node.getBoundingClientRect();
    return box.left >= row.left + inset - 1 && box.right <= row.right - inset + 1;
  }, zone);

test.beforeEach(async ({ page }) => {
  await openGroup(page, 'Navigation');
});

test('pills that fit draw no arrow and no fade', async ({ page }) => {
  const fits = card(page, FITS);
  await expect(fits.getByRole('tablist')).toBeVisible();
  await expect(fits.getByRole('button')).toHaveCount(0);
  const mask = await fits.getByRole('tablist').evaluate((list) => getComputedStyle(list).maskImage);
  expect(mask).toBe('none');
});

test('a crowded row shows an arrow only at an end with more, and nothing moves', async ({
  page,
}) => {
  const errors = collectErrors(page);
  const narrow = card(page, NARROW);
  await expect(forward(narrow)).toBeVisible();
  await expect(back(narrow)).toHaveCount(0);
  const atStart = await rowBox(narrow);

  await forward(narrow).click();
  await expect(back(narrow)).toBeVisible();
  expect(await rowBox(narrow)).toEqual(atStart);

  expect(await arrowFit(back(narrow))).toEqual({
    width: ARROW_SIDE,
    height: ARROW_SIDE,
    offCentre: 0,
  });

  await narrow.getByRole('tablist').evaluate((list) => list.scrollTo({ left: list.scrollWidth }));
  await expect(forward(narrow)).toHaveCount(0);
  await expect(back(narrow)).toBeVisible();
  expect(await rowBox(narrow)).toEqual(atStart);

  expect(await horizontalOverflow(page)).toBe(0);
  await expectNoSeriousViolations(page, '[role="tablist"]');
  expect(errors).toEqual([]);
});

test('a later selected pill is in view on load, clear of the arrows, without scrolling the page', async ({
  page,
}) => {
  const later = card(page, LATER);
  const selected = later.getByRole('tab', { selected: true });
  await expect(selected).toHaveText(/Grade 10/);
  await expect(back(later)).toBeVisible();
  // Focus-ring pad (4) + arrow (32) + gap (8).
  await expect.poll(() => clearOfArrows(selected, 44)).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('focus moves to the selected tab when the focused arrow goes away', async ({ page }) => {
  const narrow = card(page, NARROW);
  await forward(narrow).click();
  await back(narrow).focus();
  await back(narrow).press('Enter');
  await expect(back(narrow)).toHaveCount(0);
  await expect(narrow.getByRole('tab', { selected: true })).toBeFocused();
  expect(await narrow.getByRole('tablist').evaluate((list) => list.scrollLeft)).toBe(0);
});

test('a link tab is drawn exactly like a button tab', async ({ page }) => {
  const look = (tab: Locator) =>
    tab.evaluate((node) => {
      const { height, borderRadius, boxShadow, textDecorationLine, font, color } =
        getComputedStyle(node);
      return { height, borderRadius, boxShadow, textDecorationLine, font, color };
    });
  const link = card(page, 'Link tabs').getByRole('tab', { name: 'Connectors' });
  const button = card(page, 'Disabled tab').getByRole('tab', { name: 'Exports' });
  await expect(link).toHaveAttribute('href', '#connectors');
  expect(await link.evaluate((node) => node.tagName)).toBe('A');
  expect(await look(link)).toEqual(await look(button));
});
