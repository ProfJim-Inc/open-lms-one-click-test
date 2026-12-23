import { expect, test } from '../../../fixtures/test';
import { noMockApi } from '../../../helpers/mock-api';
import { OrgTreePage } from '../../../pages/org-tree-page';

const LOW = 'Region 01, site 25';
// All of it, give or take a rounded pixel.
const FULLY = 0.99;

test.skip(noMockApi, 'signing in needs the mock API');

/** Opens Operations and its first region: more than fifty rows, far more than a window holds. */
async function openLongTree(org: OrgTreePage): Promise<void> {
  await org.open();
  await org.toggle('Operations').click();
  await org.toggle('Region 01').click();
  await org.row(LOW).scrollIntoViewIfNeeded();
}

test.describe('choosing a unit low in a long tree, beside the tree', () => {
  test.skip(({ isMobile }) => isMobile, 'on a phone the card takes the place of the tree');

  for (const motion of ['no-preference', 'reduce'] as const) {
    test(`shows its card at once, and the tree stays where it was (motion: ${motion})`, async ({
      page,
      signInAs,
    }) => {
      const org = new OrgTreePage(page);
      await page.emulateMedia({ reducedMotion: motion });
      await signInAs('it-admin');
      await openLongTree(org);
      const before = await page.evaluate(() => window.scrollY);
      expect(before).toBeGreaterThan(400);

      await org.row(LOW).click();
      await expect(org.card(LOW)).toBeInViewport();
      await expect(org.button('Rename')).toBeInViewport({ ratio: FULLY });
      await expect(org.row(LOW)).toBeInViewport({ ratio: FULLY });
      expect(await page.evaluate(() => window.scrollY)).toBe(before);
    });
  }

  test('keeps the keyboard on the row, and the card reachable from it', async ({
    page,
    signInAs,
  }) => {
    const org = new OrgTreePage(page);
    await signInAs('it-admin');
    await openLongTree(org);
    await org.search.focus();
    await page.keyboard.press('Tab');
    // The last row of the tree, more than fifty rows down.
    await page.keyboard.press('End');
    await expect(org.row('Support')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(org.card('Support')).toBeInViewport();
    await expect(org.button('Rename')).toBeInViewport({ ratio: FULLY });
    await expect(org.row('Support')).toBeFocused();
    await expect(org.row('Support')).toBeInViewport({ ratio: FULLY });
  });

  test('a card taller than the window scrolls by itself, and the next one starts at its top', async ({
    page,
    signInAs,
  }) => {
    const org = new OrgTreePage(page);
    await signInAs('it-admin');
    await openLongTree(org);
    await org.row('Support').scrollIntoViewIfNeeded();
    await org.row('Support').click();
    await expect(org.people).toHaveCount(25);
    await org.button('Show more people').scrollIntoViewIfNeeded();
    await expect(org.button('Show more people')).toBeInViewport({ ratio: FULLY });
    await org.row('Sales').click();
    await expect(org.button('Rename')).toBeInViewport({ ratio: FULLY });
  });
});

test('on a phone the card takes the place of the tree, and the way back returns to the row', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.skip(!isMobile, 'beside the tree on a wide screen');
  const org = new OrgTreePage(page);
  await signInAs('it-admin');
  await openLongTree(org);
  await org.row(LOW).click();
  await expect(org.card(LOW)).toBeVisible();
  await expect(org.back).toBeInViewport({ ratio: FULLY });
  await org.back.click();
  await expect(org.row(LOW)).toBeFocused();
  await expect(org.row(LOW)).toBeInViewport({ ratio: FULLY });
});
