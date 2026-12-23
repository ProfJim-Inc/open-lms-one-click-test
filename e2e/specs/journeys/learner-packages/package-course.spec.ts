import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { stored } from '../../../helpers/learning';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';
import { COURSE_IDS } from '../../../mock-api/courses';
import { PackagePage } from '../../../pages/package-page';

const UPRIGHT = { width: 390, height: 844 };
const ON_ITS_SIDE = { width: 844, height: 390 };
const SMALL_ON_ITS_SIDE = { width: 667, height: 375 };
const PERCENT = 'aria-valuenow';

test.describe('a course that is a package', () => {
  test('SCORM: starts on a press, shows progress, and completes when the content says so', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new PackagePage(page);
    const token = await signInAs('package-learner');
    await learner.openCourse(COURSE_IDS.chemicals);
    await test.step('nothing starts until the learner presses start', async () => {
      await expect(learner.heading('Handling chemicals')).toBeVisible();
      await expect(learner.frame).toHaveCount(0);
      expect((await stored(request, token, COURSE_IDS.chemicals)).calls.launch).toBe(0);
      await expectNoA11yViolations(page);
    });
    await test.step('the content plays under the page’s own heading', async () => {
      await learner.start();
      await expect(learner.frame).toBeFocused();
      await expect(learner.heading('Handling chemicals')).toBeVisible();
      await expectNoA11yViolations(page);
    });
    await test.step('what it saves shows as progress', async () => {
      await learner.inLesson('Read on and save').click();
      await expect(learner.progressBar).toHaveAttribute(PERCENT, '10', { timeout: 15_000 });
    });
    await test.step('finishing completes the course and leaves the content open', async () => {
      await learner.inLesson('Finish the lesson').click();
      await expect(learner.completed).toBeVisible();
      await expect(learner.progressBar).toHaveAttribute(PERCENT, '100');
      await expect(learner.frame).toBeVisible();
      await expectNoA11yViolations(page);
    });
    expect((await stored(request, token, COURSE_IDS.chemicals)).calls.launch).toBe(1);
  });

  test('closing lets the content save its last work, and it carries on from there', async ({
    page,
    signInAs,
  }) => {
    const learner = new PackagePage(page);
    await signInAs('package-learner');
    await learner.openCourse(COURSE_IDS.chemicals);
    await learner.start();
    await learner.inLesson('Read on').click();
    await learner.inLesson('Read on').click();
    await learner.button('Close the course').click();
    await expect(learner.note('The course is closed.')).toBeVisible();
    await expect(learner.progressBar).toHaveAttribute(PERCENT, '20');
    await learner.start('Continue the course');
    await expect(learner.place).toHaveText('Page 3 of 11');
  });

  test('leaving the page with the content open keeps its last work too', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new PackagePage(page);
    const token = await signInAs('package-learner');
    await learner.openCourse(COURSE_IDS.chemicals);
    await learner.start();
    await learner.inLesson('Read on').click();
    await page.getByRole('main').getByRole('link').first().click();
    await expect(learner.frame).toHaveCount(0);
    await expect
      .poll(async () => (await stored(request, token, COURSE_IDS.chemicals)).attempt?.progress)
      .toBe(0.1);
  });

  test('a phone, upright and on its side: the content fits, and turning keeps its place', async ({
    page,
    signInAs,
  }) => {
    const learner = new PackagePage(page);
    await page.setViewportSize(UPRIGHT);
    await signInAs('package-learner');
    await learner.openCourse(COURSE_IDS.chemicals);
    await learner.start();
    await learner.inLesson('Read on').click();
    for (const size of [UPRIGHT, ON_ITS_SIDE, SMALL_ON_ITS_SIDE, UPRIGHT]) {
      await page.setViewportSize(size);
      await expect(learner.place).toHaveText('Page 2 of 11');
      await expectNoHorizontalOverflow(page);
      const box = await learner.frame.boundingBox();
      expect(box?.width).toBeLessThanOrEqual(size.width);
      expect(box?.width).toBeGreaterThan(size.width * 0.75);
      // Some of the page stays in reach of a finger, or nobody could scroll away again.
      expect(box?.height).toBeLessThanOrEqual(size.height - 100);
      await expectTouchTarget(learner.button('Close the course'), 'Close the course');
    }
  });

  test('cmi5 in the page: its progress shows without a word from the content', async ({
    page,
    signInAs,
  }) => {
    const learner = new PackagePage(page);
    await signInAs('package-learner');
    await learner.openCourse(COURSE_IDS.ladders);
    await learner.start();
    await learner.inLesson('Read on and save').click();
    await learner.comeBack();
    await expect(learner.progressBar).toHaveAttribute(PERCENT, '10');
    await learner.inLesson('Finish the lesson').click();
    await learner.comeBack();
    await expect(learner.completed).toBeVisible();
  });

  test('cmi5 in a tab of its own: completed by the time the learner is back', async ({
    page,
    signInAs,
  }) => {
    const learner = new PackagePage(page);
    await signInAs('package-learner');
    await learner.openCourse(COURSE_IDS.forklifts);
    await learner.button('Start the course').click();
    const link = learner.link(/^Open the course/);
    await expectTouchTarget(link, 'Open the course');
    // The title comes after the page itself.
    await expect(page).toHaveTitle(/Driving a forklift/);
    await expectNoA11yViolations(page);
    const opening = page.waitForEvent('popup');
    await link.click();
    const tab = await opening;
    await expect(learner.message('The course is open in another tab')).toBeVisible();
    await expect(link).toHaveCount(0);
    await tab.getByRole('button', { name: 'Finish the lesson' }).click();
    await expect(tab.getByRole('status')).toHaveText('Page 11 of 11');
    await tab.close();
    await learner.comeBack();
    await expect(learner.completed).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
