import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { change, stored } from '../../../helpers/learning';
import { expectTouchTarget } from '../../../helpers/targets';
import { itemId, MODULE_COURSES } from '../../../mock-api/module-courses';
import { LearnerModulesPage } from '../../../pages/learner-modules-page';

const ONBOARDING = MODULE_COURSES.onboarding;
const item = (place: number) => `/courses/${ONBOARDING}/items/${itemId('onboarding', place)}`;
const SAVE_WITHIN = { timeout: 15_000 };

test.describe('a course made of modules', () => {
  test('from My courses to its modules, and into an item on a press', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new LearnerModulesPage(page);
    const token = await signInAs('modules-learner');
    await learner.open();
    await expect(learner.row('Sales onboarding')).toContainText('6 items');
    await learner.link('Continue Sales onboarding').click();

    await expect(learner.heading('Sales onboarding')).toBeVisible();
    await expect(learner.details).toContainText('1 of 6 done');
    await expectNoA11yViolations(page);
    await learner.details.getByRole('link', { name: 'Continue' }).click();

    await expect(learner.heading('Why price objections happen')).toBeVisible();
    await expect(learner.main).toBeFocused();
    await expect(learner.current).toContainText('Why price objections happen');
    expect((await stored(request, token, ONBOARDING)).calls.launch).toBe(0);
  });

  test('a video: it counts in the list, and the learner moves on, not the page', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerModulesPage(page);
    await signInAs('modules-learner');
    await learner.open(item(2));
    await expect(learner.outline).toContainText('1 of 6 done');
    await learner.button('Start the video').click();
    await expect(learner.itemCompleted).toBeVisible(SAVE_WITHIN);
    await expect(learner.outline).toContainText('2 of 6 done');
    await expect(learner.inOutline('Why price objections happen')).toContainText('Done');
    await expect
      .poll(() => learner.video.evaluate((video: HTMLVideoElement) => video.ended), SAVE_WITHIN)
      .toBe(true);
    await expect(learner.heading('Why price objections happen')).toBeVisible();
    await expectNoA11yViolations(page);

    await learner.next.click();
    await expect(learner.heading('Our pricing page')).toBeVisible();
    await expect(learner.main).toBeFocused();
    await expect(learner.video).toHaveCount(0);
    await learner.previous.click();
    await expect(learner.button('Watch again')).toBeVisible();
  });

  test('a web page: it opens in a new tab, and its item is done', async ({
    page,
    context,
    signInAs,
  }) => {
    const learner = new LearnerModulesPage(page);
    await signInAs('modules-learner');
    await learner.open(item(3));
    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      learner.button(/^Open the page/).click(),
    ]);
    await tab.waitForLoadState();
    expect(tab.url()).toContain('/__pages/pricing');
    await tab.close();
    await expect(learner.itemCompleted).toBeVisible(SAVE_WITHIN);
  });

  test('packages: each plays as an item and saves to it, not to its neighbour', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new LearnerModulesPage(page);
    const token = await signInAs('modules-learner');
    await learner.open(item(4));
    await learner.start('Start the item');
    await learner.inLesson('Finish the lesson').click();
    await expect(learner.itemCompleted).toBeVisible(SAVE_WITHIN);
    await expect(learner.frame).toBeVisible();
    await learner.next.click();
    await expect(learner.heading('Renewal call')).toBeVisible();
    await learner.start('Start the item');
    await learner.inLesson('Read on').click();
    await learner.previous.click();
    await expect(learner.heading('Pricing game')).toBeVisible();
    const progress = async (place: number) =>
      (await stored(request, token, itemId('onboarding', place))).attempt?.progress;
    await expect.poll(() => progress(5)).toBe(0.1);
    expect(await progress(4)).toBe(1);
  });

  test('items open in any order, from the list, by keyboard', async ({ page, signInAs }) => {
    const learner = new LearnerModulesPage(page);
    await signInAs('modules-learner');
    await learner.open(item(2));
    const module = learner.module('Before you go');
    await expect(learner.inOutline('Sales handbook')).toBeHidden();
    await module.focus();
    await page.keyboard.press('Enter');
    await expect(module).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await expect(learner.inOutline('Sales handbook')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(learner.heading('Sales handbook')).toBeVisible();
    await expect(learner.next).toHaveCount(0);
  });

  test('what a finger presses is large enough', async ({ page, signInAs }) => {
    const learner = new LearnerModulesPage(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await signInAs('modules-learner');
    await learner.open(item(2));
    await expectTouchTarget(learner.next, 'Next item');
    await expectTouchTarget(learner.previous, 'Previous');
    await expectTouchTarget(learner.module('Practice'), 'a module');
    await expectTouchTarget(learner.inOutline('Welcome'), 'an item');
    await expectTouchTarget(learner.link('Sales onboarding'), 'the way back');
    await learner.openCourse(ONBOARDING);
    await expectTouchTarget(learner.link('Open Our pricing page'), 'Open');
  });

  test('someone who had finished before an item was added stays finished', async ({
    page,
    context,
    signInAs,
  }) => {
    const learner = new LearnerModulesPage(page);
    await signInAs('modules-learner');
    await learner.openCourse(MODULE_COURSES.grown);
    await expect(learner.details).toContainText('Completed 8 Dec 2026');
    await expect(learner.details).toContainText('1 item was added since then.');
    await expectNoA11yViolations(page);
    await learner.link('Start New rules for photos').click();
    await expect(learner.main).toContainText('your course stays completed');
    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      learner.button(/^Open the page/).click(),
    ]);
    await tab.close();
    await learner.button('I have finished').click(SAVE_WITHIN);
    await expect(learner.completed).toContainText('on 8 Dec 2026');
    await expect(learner.backToCourses).toBeVisible();
  });

  test('a course of one item looks like any course: no list, no next', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerModulesPage(page);
    await signInAs('modules-learner');
    await learner.openCourse(MODULE_COURSES.single);
    await expect(learner.heading('Your first day')).toBeVisible();
    await expect(learner.main).toContainText('This course is a page on another site');
    await expect(learner.outline).toHaveCount(0);
    await expect(learner.next).toHaveCount(0);
    await expect(learner.link('My courses')).toBeVisible();
  });
});

test.describe('a course made of modules, when something goes wrong', () => {
  test('an item taken out while its page was open', async ({
    request,
    pageExpecting,
    signInAs,
  }) => {
    const page = await pageExpecting([/404/]);
    const learner = new LearnerModulesPage(page);
    const token = await signInAs('modules-learner');
    await learner.open(item(2));
    const gone = { courseId: ONBOARDING, itemId: itemId('onboarding', 2) };
    await change(request, token, { action: 'remove-item', ...gone });
    await learner.button('Start the video').click();
    await expect(learner.message('This item is not in the course')).toBeVisible();
    expect(await learner.focusIsOn('This item is not in the course')).toBe(true);
    await learner.link('Back to Sales onboarding').click();
    await expect(learner.details).toContainText('1 of 5 done');
  });

  test('modules that do not load can be tried again', async ({ page, request, signInAs }) => {
    const learner = new LearnerModulesPage(page);
    const token = await signInAs('modules-learner');
    // The page asks once more by itself before it leaves that to the learner.
    await change(request, token, { action: 'fail-outlines', count: 2 });
    await learner.openCourse(ONBOARDING);
    await expect(learner.message('Something went wrong')).toBeVisible();
    await learner.button('Try again').click();
    await expect(learner.heading('Sales onboarding')).toBeVisible();
  });
});
