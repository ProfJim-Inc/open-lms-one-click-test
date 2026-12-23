import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';
import { FIXTURES } from '../../../mock-api/people-data';
import { PeoplePage } from '../../../pages/people-page';

const SIZES = [
  { name: 'the narrowest, or 400% zoom', width: 320, height: 640 },
  { name: 'phone portrait, small', width: 360, height: 800 },
  { name: 'phone portrait', width: 390, height: 844 },
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'tablet portrait', width: 768, height: 1024 },
  { name: 'tablet landscape', width: 1024, height: 768 },
  { name: 'small desktop', width: 1280, height: 720 },
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'big desktop', width: 1920, height: 1080 },
];
// A phone held upright.
const UPRIGHT = { width: 390, height: 844 };

/** Runs `check` at every size, on the page as it stands. */
async function atEverySize(page: Page, check: () => Promise<void>): Promise<void> {
  for (const { name, width, height } of SIZES) {
    await test.step(`${name}, ${width} x ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await check();
      await expectNoHorizontalOverflow(page);
      await expectNoA11yViolations(page);
    });
  }
}

/** On screen without scrolling the page: what a dialog's buttons must always be. */
async function expectReachable(target: Locator, page: Page, touch: boolean): Promise<void> {
  await expect(target).toBeInViewport({ ratio: 1 });
  if (touch) {
    await expectTouchTarget(target, 'the button');
  }
}

test.describe('the people screens at every size', () => {
  test('the list: its main action, search and one filter for roles', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    test.slow();
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList();
    await atEverySize(page, async () => {
      await expectReachable(people.inviteButton, page, isMobile);
      await expect(people.search).toBeVisible();
      const roles = people.roleSelect.or(people.roleChoice('All')).filter({ visible: true });
      await expect(roles).toHaveCount(1);
      await expect(people.people.first()).toBeVisible();
    });
  });

  test('the roles to filter by stay on one line', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList();
    for (const width of [1180, 1240, 1280, 1366, 1440, 1920]) {
      await test.step(`${width} wide`, async () => {
        await page.setViewportSize({ width, height: 800 });
        await expect(
          people.roleSelect.or(people.roleChoice('All')).filter({ visible: true }),
        ).toHaveCount(1);
        if (await people.roleSelect.isVisible()) {
          return;
        }
        const [first, last, search] = await Promise.all([
          people.roleChoice('All').boundingBox(),
          people.roleChoice('Learners').boundingBox(),
          people.search.boundingBox(),
        ]);
        expect(last?.y).toBe(first?.y);
        expect(search?.width, 'the search keeps room for a name').toBeGreaterThan(180);
      });
    }
    await expect(people.roleChoice('All')).toBeVisible();
  });

  test('an ordinary email is read whole, not cut at the width of the name', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList('?q=aiko.eze');
    const email = people.main.getByText('aiko.eze@example.org').filter({ visible: true });
    for (const { name, width, height } of SIZES.filter((size) => size.width >= UPRIGHT.width)) {
      await test.step(name, async () => {
        await page.setViewportSize({ width, height });
        await expect(email).toHaveCount(1);
        const hidden = await email.evaluate((line) => line.scrollWidth - line.clientWidth);
        expect(hidden).toBeLessThanOrEqual(0);
      });
    }
  });

  test('the longest name and email there can be', async ({ page, signInAs }) => {
    test.slow();
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList('?q=wolfe');
    await atEverySize(page, async () => expect(people.people).toHaveCount(1));
    await people.openPerson(FIXTURES.longName);
    await atEverySize(page, async () => expect(people.section('Details')).toBeVisible());
  });

  test('deactivating: the question and both answers stay on screen', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    test.slow();
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openPerson(FIXTURES.plain);
    await people.button('Deactivate').click();
    await atEverySize(page, async () => {
      await expectReachable(people.dialogButton('Cancel'), page, isMobile);
      await expectReachable(people.dialogButton('Deactivate'), page, isMobile);
    });
    await page.setViewportSize(UPRIGHT);
    await page.keyboard.press('Escape');
    await expect(people.dialog).toHaveCount(0);
  });
});
