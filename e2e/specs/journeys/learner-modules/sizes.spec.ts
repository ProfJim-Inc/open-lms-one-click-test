import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { EDGE_SIZES, SIZES } from '../../../helpers/sizes';
import { itemId, MODULE_COURSES } from '../../../mock-api/module-courses';
import { LearnerModulesPage } from '../../../pages/learner-modules-page';

const path = (key: 'onboarding' | 'biggest', place: number) =>
  `/courses/${MODULE_COURSES[key]}/items/${itemId(key, place)}`;
/** In the middle of the list, so it has to be scrolled to. */
const FAR = 95;
/** The faded part of the list is moved out of sight. */
const NO_FADE = '100% calc(100% + 40px)';

test.describe('a course made of modules, at every size', () => {
  test.slow();

  test('its modules, and one item with the list', async ({ page, signInAs }) => {
    const learner = new LearnerModulesPage(page);
    await signInAs('modules-learner');
    await learner.openCourse(MODULE_COURSES.onboarding);
    await atEverySize(page, () => expect(learner.heading('Sales onboarding')).toBeVisible());
    await learner.open(path('onboarding', 2));
    await atEverySize(page, () => expect(learner.outline).toBeVisible());
  });

  test('200 items and the longest names fit, and the open one is in view', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerModulesPage(page);
    await signInAs('modules-learner');
    const overview = `/courses/${MODULE_COURSES.biggest}`;
    for (const address of ['/courses', overview, path('biggest', FAR)]) {
      await learner.open(address);
      for (const { name, width, height } of [...EDGE_SIZES, ...SIZES]) {
        await test.step(`${name}, ${width} x ${height}`, async () => {
          await page.setViewportSize({ width, height });
          await expectNoHorizontalOverflow(page);
        });
      }
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();
    await expect(learner.current).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expectNoA11yViolations(page);
  });

  test('the list fades where it goes on, and not where it ends', async ({ page, signInAs }) => {
    const learner = new LearnerModulesPage(page);
    const fade = () => learner.outline.evaluate((list) => getComputedStyle(list).maskSize);
    await page.setViewportSize({ width: 1280, height: 720 });
    await signInAs('modules-learner');
    await learner.open(path('onboarding', 2));
    await expect.poll(fade).toBe(NO_FADE);
    await learner.open(path('biggest', FAR));
    await expect.poll(fade).toBe('100% 100%');
    await learner.outline.evaluate((list) => list.scrollTo(0, list.scrollHeight));
    await expect.poll(fade).toBe(NO_FADE);
  });

  test('on a phone on its side the list is beside the video, and turning keeps it playing', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerModulesPage(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs('modules-learner');
    await learner.open(path('onboarding', 2));
    await learner.button('Start the video').click();
    await expect.poll(() => learner.position()).toBeGreaterThan(0.5);
    const video = await learner.video.elementHandle();
    const boxes = async () => {
      const [player, list] = await Promise.all([
        learner.video.boundingBox(),
        learner.outline.boundingBox(),
      ]);
      return { player: player!, list: list! };
    };
    const upright = await boxes();
    expect(upright.list.y).toBeGreaterThan(upright.player.y + upright.player.height);

    await page.setViewportSize({ width: 844, height: 390 });
    const turned = await boxes();
    expect(turned.list.x).toBeGreaterThanOrEqual(turned.player.x + turned.player.width);
    expect(await video?.evaluate((element) => element.isConnected)).toBe(true);
    await expectNoHorizontalOverflow(page);
  });
});
