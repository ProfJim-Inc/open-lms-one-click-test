import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { change, stored } from '../../../helpers/learning';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';
import { COURSE_IDS } from '../../../mock-api/courses';
import { LearnerPage } from '../../../pages/learner-page';

const OPEN = /^Open the page/;
// The page reads its course again after a press. The browser's own line about it has no address.
const TAKEN_DOWN = [
  new RegExp(`^HTTP 409: [^?]+/learner-api/me/courses/${COURSE_IDS.conduct}$`),
  /^console error: Failed to load resource: .* status of 409 /,
];

test.describe('a link course', () => {
  test('set to complete on open: completes when the learner opens it, not before', async ({
    page,
    context,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.conduct);
    await expect(learner.heading('Code of conduct')).toBeVisible();

    await test.step('before the click: not complete, and it says when it will be', async () => {
      await expect(learner.main).toContainText('It opens in a new tab at localhost.');
      await expect(learner.main).toContainText('It counts as completed once you open it.');
      await expect(learner.completed).toHaveCount(0);
      expect((await stored(request, token, COURSE_IDS.conduct)).calls.launch).toBe(0);
      await expectNoA11yViolations(page);
      await expectNoHorizontalOverflow(page);
      await expectTouchTarget(learner.button(OPEN), 'Open the page');
    });

    const opened = await test.step('the click opens the page in a new tab', async () => {
      const [tab] = await Promise.all([context.waitForEvent('page'), learner.button(OPEN).click()]);
      await tab.waitForLoadState();
      expect(tab.url()).toContain('/__pages/code-of-conduct');
      return tab;
    });

    await test.step('the other site cannot reach back, and is not told where it came from', async () => {
      expect(await opened.evaluate(() => window.opener)).toBeNull();
      expect(await opened.evaluate(() => document.referrer)).toBe('');
    });

    await test.step('the course page shows the completion the server recorded', async () => {
      await expect(learner.completed).toBeVisible();
      await expect(learner.backToCourses).toBeVisible();
      const after = await stored(request, token, COURSE_IDS.conduct);
      expect(after.calls.launch).toBe(1);
      expect(after.completedAt).not.toBeNull();
    });

    await test.step('My courses shows it completed, with no stale list', async () => {
      await learner.backToCourses.click();
      await learner.showFinished();
      await expect(learner.row('Code of conduct')).toContainText('Completed');
    });
  });

  test('a launch that fails lands the new tab on the course page, which says so', async ({
    page,
    context,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.conduct);
    await change(request, token, { action: 'fail-launches', count: 1 });
    const [tab] = await Promise.all([context.waitForEvent('page'), learner.button(OPEN).click()]);
    const inTab = new LearnerPage(tab);
    await expect(inTab.heading('Code of conduct')).toBeVisible();
    await expect(inTab.main).toContainText('The page could not be opened. Try again.');
    // The note is taken out of the address, so a reload or a bookmark does not repeat it.
    await expect(tab).toHaveURL(new RegExp(`/courses/${COURSE_IDS.conduct}$`));
    await expect(learner.completed).toHaveCount(0);
    expect((await stored(request, token, COURSE_IDS.conduct)).completedAt).toBeNull();

    await test.step('pressing again from that tab opens the page and completes it', async () => {
      const [again] = await Promise.all([context.waitForEvent('page'), inTab.button(OPEN).click()]);
      await again.waitForLoadState();
      expect(again.url()).toContain('/__pages/code-of-conduct');
      await expect(inTab.completed).toBeVisible();
      await expect(inTab.main).not.toContainText('could not be opened');
      await tab.waitForLoadState('networkidle');
      await expect(tab).toHaveURL(new RegExp(`/courses/${COURSE_IDS.conduct}$`));
    });
  });

  test('a course taken down before the press: the new tab says so, nothing completes', async ({
    pageExpecting,
    context,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting(TAKEN_DOWN);
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.conduct);
    await change(request, token, { action: 'unpublish', courseId: COURSE_IDS.conduct });
    const [tab] = await Promise.all([context.waitForEvent('page'), learner.button(OPEN).click()]);
    await expect(
      new LearnerPage(tab).heading('This course is not available right now'),
    ).toBeVisible();
    expect((await stored(request, token, COURSE_IDS.conduct)).completedAt).toBeNull();
  });

  test('a double press opens one tab and launches once', async ({
    page,
    context,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.handbook);
    const tabs: unknown[] = [];
    context.on('page', (tab) => tabs.push(tab));
    await learner.button(OPEN).dblclick();
    await expect(learner.button('I have finished')).toBeVisible();
    expect(tabs).toHaveLength(1);
    expect((await stored(request, token, COURSE_IDS.handbook)).calls.launch).toBe(1);
  });

  test('set to complete on confirm: "I have finished" only once opened, and only once', async ({
    page,
    context,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.handbook);

    await test.step('before opening there is nothing to confirm', async () => {
      await expect(learner.main).toContainText('come back here and choose I have finished');
      await expect(learner.button('I have finished')).toHaveCount(0);
    });
    await test.step('opening it starts the course but does not complete it', async () => {
      await Promise.all([context.waitForEvent('page'), learner.button(OPEN).click()]);
      await expect(learner.button('I have finished')).toBeVisible();
      await expect(learner.completed).toHaveCount(0);
      expect((await stored(request, token, COURSE_IDS.handbook)).completedAt).toBeNull();
    });
    await test.step('a double press on "I have finished" confirms once', async () => {
      await learner.button('I have finished').dblclick();
      await expect(learner.completed).toBeVisible();
      const after = await stored(request, token, COURSE_IDS.handbook);
      expect(after.calls.complete).toBe(1);
      expect(after.completedAt).not.toBeNull();
      await expect(learner.button('I have finished')).toHaveCount(0);
    });
    await test.step('browser Back shows My courses as it is now', async () => {
      await learner.backToCourses.click();
      await learner.showFinished();
      await expect(learner.row('Staff handbook')).toContainText('Completed');
      await learner.courseLink('Staff handbook').click();
      await expect(learner.heading('Staff handbook')).toBeVisible();
      await page.goBack();
      await expect(learner.heading('My courses')).toBeVisible();
      await learner.showFinished();
      await expect(learner.row('Staff handbook')).toContainText('Completed');
    });
  });

  test('fits a phone and reads well', async ({ page, signInAs, isMobile }) => {
    test.skip(!isMobile, 'the phone layout');
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await page.setViewportSize({ width: 360, height: 740 });
    await learner.openCourse(COURSE_IDS.handbook);
    await expect(learner.heading('Staff handbook')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoA11yViolations(page);
    await expectTouchTarget(learner.link('My courses'), 'the way back');
  });
});
