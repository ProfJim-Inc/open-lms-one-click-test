import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { noMockApi } from '../../../helpers/mock-api';
import { COURSES } from '../../../mock-api/courses-data';
import { DIVIDED as D } from '../../../mock-api/modules-data';
import { ModulesPage } from '../../../pages/modules-page';

const NO_GRIPS = 'a phone has the menus instead';
const START = [
  [D.basics, D.welcome, D.tour],
  [D.practice, D.lab],
] as const;

test.skip(noMockApi, 'signs in through the mock API');

async function boxOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error('it is not on the page');
  }
  return box;
}

/** Drags with the mouse and stops over a place, so that the page draws where it would land. */
async function dragOver(page: Page, grip: Locator, target: Locator, share: number): Promise<void> {
  const [from, to] = [await boxOf(grip), await boxOf(target)];
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + from.width, to.y + to.height * share, { steps: 8 });
  await expect(page.locator('[data-lifted]')).toHaveCount(1);
  await expect(page.locator('[data-drop]')).toHaveCount(1);
}

test('modules and items are dragged into order with the mouse', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.skip(isMobile, NO_GRIPS);
  const modules = new ModulesPage(page);
  // High enough for the whole course, so that nothing scrolls while it is dragged.
  await page.setViewportSize({ width: 1280, height: 1100 });
  await signInAs('author');
  await modules.open(COURSES.divided);

  await test.step('Escape puts it back', async () => {
    const grip = modules.grip(modules.item(D.welcome), 'item');
    await dragOver(page, grip, modules.item(D.lab), 0.9);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-lifted]')).toHaveCount(0);
    await page.mouse.up();
    await modules.expectOutline(START);
  });

  await test.step('an item goes to another module', async () => {
    const grip = modules.grip(modules.item(D.welcome), 'item');
    await dragOver(page, grip, modules.item(D.lab), 0.9);
    await page.mouse.up();
    await modules.expectOutline([
      [D.basics, D.tour],
      [D.practice, D.lab, D.welcome],
    ]);
  });

  await test.step('a module goes over the one before it', async () => {
    await dragOver(page, modules.grip(modules.moduleRow(2), 'module'), modules.moduleRow(1), 0.1);
    await page.mouse.up();
    await modules.expectOutline([
      [D.practice, D.lab, D.welcome],
      [D.basics, D.tour],
    ]);
  });
});

test.describe('on a tablet', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });

  test('an item is dragged with a finger, and the page does not scroll under it', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    test.skip(isMobile, NO_GRIPS);
    const modules = new ModulesPage(page);
    await signInAs('author');
    await modules.open(COURSES.divided);
    const touch = await page.context().newCDPSession(page);
    const from = await boxOf(modules.grip(modules.item(D.tour), 'item'));
    const to = await boxOf(modules.item(D.welcome));
    const [x, start] = [from.x + from.width / 2, from.y + from.height / 2];
    const finger = (type: 'touchStart' | 'touchMove', y: number) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y }] });
    const before = await page.evaluate(() => window.scrollY);
    await finger('touchStart', start);
    for (let step = 1; step <= 6; step += 1) {
      await finger('touchMove', start + ((to.y + 4 - start) * step) / 6);
    }
    await expect(page.locator('[data-drop]')).toHaveCount(1);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await modules.expectOutline([[D.basics, D.tour, D.welcome], START[1]]);
  });
});
