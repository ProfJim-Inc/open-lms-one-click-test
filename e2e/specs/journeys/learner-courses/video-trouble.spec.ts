import type { Browser, Page } from '@playwright/test';
import { ACCESS_TOKEN_COOKIE } from '../../../fixtures/test';
import { collectPageProblems } from '../../../fixtures/page-problems';
import { expect, test } from '../../../fixtures/learner';
import { change, stored } from '../../../helpers/learning';
import { COURSE_IDS } from '../../../mock-api/courses';
import { LearnerPage } from '../../../pages/learner-page';

const NOT_SAVED = 'Not saved yet. Trying again.';
const PROGRESS = String.raw`/learner-api/me/attempts/[^/]+/progress`;
const failed = (status: number): RegExp[] => [
  new RegExp(`HTTP ${status}: .*${PROGRESS}`),
  new RegExp(`status of ${status}`),
];

const ELSEWHERE = 'This course was opened again somewhere else, so time here is no longer counted.';

test.describe('a video course when things go wrong', () => {
  test('offline and back: retries quietly, then carries on with no time lost or doubled', async ({
    context,
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting([/ERR_INTERNET_DISCONNECTED/, /request failed: /]);
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.fire);
    const started = Date.now();
    await learner.button('Continue the video').click();
    await expect.poll(() => learner.isPaused()).toBe(false);

    await context.setOffline(true);
    await expect(learner.main.getByText(NOT_SAVED)).toBeVisible({ timeout: 10_000 });
    await expect(learner.main.getByRole('alert')).toHaveCount(0);
    await page.waitForTimeout(2000);
    await context.setOffline(false);
    await expect(learner.main.getByText(NOT_SAVED)).toHaveCount(0, { timeout: 10_000 });

    await page.waitForTimeout(2000);
    await learner.pause();
    const wall = (Date.now() - started) / 1000;
    await expect
      .poll(async () => (await stored(request, token, COURSE_IDS.fire)).attempt?.claimedSeconds)
      .toBeGreaterThan(24);
    const credited =
      ((await stored(request, token, COURSE_IDS.fire)).attempt?.timeSpentSeconds ?? 0) - 20;
    // Not doubled by the retries, and the time played offline is not lost.
    expect(credited).toBeLessThanOrEqual(wall + 1);
    expect(credited).toBeGreaterThanOrEqual(wall - 3);
  });

  test('the API failing for a while: retries, and the message goes once a report saves', async ({
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting([...failed(500), ...failed(502)]);
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.fire);
    await learner.button('Continue the video').click();
    await expect.poll(() => learner.isPaused()).toBe(false);
    await change(request, token, { action: 'fail-reports', count: 2 });
    await expect(learner.main.getByText(NOT_SAVED)).toBeVisible({ timeout: 10_000 });
    await expect(learner.main.getByText(NOT_SAVED)).toHaveCount(0, { timeout: 15_000 });
    expect(await learner.isPaused()).toBe(false);
  });

  test('the session expiring mid-video pauses it; trying again carries on, no new launch', async ({
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting(failed(401));
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.fire);
    await learner.button('Continue the video').click();
    await expect.poll(() => learner.isPaused()).toBe(false);

    await change(request, token, { action: 'expire' });
    await expect(learner.message('You are signed out')).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => learner.isPaused()).toBe(true);
    const reportsWhileOut = (await stored(request, token, COURSE_IDS.fire)).calls.progress;

    await change(request, token, { action: 'restore' });
    await learner.button('Try again').click();
    await expect(learner.message('You are signed out')).toHaveCount(0);
    await learner.play();
    await expect
      .poll(async () => (await stored(request, token, COURSE_IDS.fire)).calls.progress)
      .toBeGreaterThan(reportsWhileOut);
    expect((await stored(request, token, COURSE_IDS.fire)).calls.launch).toBe(1);
  });

  test('the course taken down mid-video: a clear page, and the time watched is kept', async ({
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting(failed(409));
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.fire);
    await learner.button('Continue the video').click();
    await expect.poll(() => learner.isPaused()).toBe(false);
    await page.waitForTimeout(2000);
    await change(request, token, { action: 'unpublish', courseId: COURSE_IDS.fire });
    await expect(learner.message('This course is not available right now')).toBeVisible({
      timeout: 10_000,
    });
    await expect(learner.video).toHaveCount(0);
    await expect.poll(() => learner.focusIsOn('This course is not available right now')).toBe(true);
    await expect(learner.backToCourses).toBeVisible();
    expect(
      (await stored(request, token, COURSE_IDS.fire)).attempt?.timeSpentSeconds,
    ).toBeGreaterThan(20);
  });

  test('the enrolment removed mid-video: a clear page with the way back', async ({
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting(failed(403));
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.fire);
    await learner.button('Continue the video').click();
    await expect.poll(() => learner.isPaused()).toBe(false);
    await change(request, token, { action: 'remove', courseId: COURSE_IDS.fire });
    await expect(learner.message('You are no longer enrolled in this course')).toBeVisible({
      timeout: 10_000,
    });
    await learner.backToCourses.click();
    await expect(learner.heading('My courses')).toBeVisible();
    await expect(learner.row('Fire safety basics')).toHaveCount(0);
  });

  test('a report saved but answered with an error is sent again and counted once', async ({
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting(failed(500));
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.fire);
    await change(request, token, { action: 'lose-answers', count: 1 });
    const started = Date.now();
    await learner.button('Continue the video').click();
    await expect.poll(() => learner.isPaused()).toBe(false);
    await expect(learner.main.getByText(NOT_SAVED)).toBeVisible({ timeout: 10_000 });
    await expect(learner.main.getByText(NOT_SAVED)).toHaveCount(0, { timeout: 10_000 });
    await page.waitForTimeout(1000);
    await learner.pause();
    const wall = (Date.now() - started) / 1000;
    // The pause's own report may still be on its way, so both are read until they agree.
    await expect(async () => {
      const spent = (await stored(request, token, COURSE_IDS.fire)).attempt?.timeSpentSeconds ?? 0;
      const shown = String(Math.floor((spent / 60) * 100));
      await expect(learner.progressBar).toHaveAttribute('aria-valuenow', shown, { timeout: 500 });
    }).toPass({ timeout: 10_000 });
    const saved = (await stored(request, token, COURSE_IDS.fire)).attempt;
    const credited = (saved?.timeSpentSeconds ?? 0) - 20;
    expect(credited).toBeLessThanOrEqual(wall + 1);
    expect(credited).toBeGreaterThanOrEqual(wall - 3);
  });
});

test.describe('the same video course on two devices', () => {
  const OPENED_AGAIN = [...failed(409)];

  /** The same learner, signed in on a second device: a browser of its own. */
  async function secondDevice(
    browser: Browser,
    baseURL: string | undefined,
    token: string,
  ): Promise<{ page: Page; problems: string[]; close: () => Promise<void> }> {
    const context = await browser.newContext({ baseURL });
    await context.addCookies([{ name: ACCESS_TOKEN_COOKIE, value: token, url: baseURL }]);
    const page = await context.newPage();
    return { page, problems: collectPageProblems(page), close: () => context.close() };
  }

  const stray = (problems: string[]): string[] =>
    problems.filter(
      (problem) =>
        !OPENED_AGAIN.some((one) => one.test(problem)) &&
        !/\/__media\/\S+ \(net::ERR_ABORTED\)/.test(problem),
    );

  test('the older player stops and says so, the newer counts, and it can be opened again here', async ({
    browser,
    baseURL,
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting(OPENED_AGAIN);
    const first = new LearnerPage(page);
    const token = await signInAs('learner');
    await first.openCourse(COURSE_IDS.fire);
    await first.button('Continue the video').click();
    await expect.poll(() => first.isPaused()).toBe(false);

    const device = await secondDevice(browser, baseURL, token);
    const second = new LearnerPage(device.page);
    try {
      await test.step('opening it on the other device stops this one at its next report', async () => {
        await second.openCourse(COURSE_IDS.fire);
        await second.button('Continue the video').click();
        await expect.poll(() => second.isPaused()).toBe(false);
        await expect(first.main.getByText(ELSEWHERE)).toBeVisible({ timeout: 10_000 });
        await expect(first.video).toHaveCount(0);
        await expect
          .poll(() => page.evaluate(() => document.activeElement?.textContent ?? ''))
          .toContain(ELSEWHERE);
      });
      await test.step('the newer player keeps counting, and nothing more comes from the old one', async () => {
        const before =
          (await stored(request, token, COURSE_IDS.fire)).attempt?.timeSpentSeconds ?? 0;
        const refused = (await stored(request, token, COURSE_IDS.fire)).calls.progress;
        await device.page.waitForTimeout(3000);
        const after = await stored(request, token, COURSE_IDS.fire);
        expect(after.attempt?.timeSpentSeconds ?? 0).toBeGreaterThan(before + 1.5);
        await expect(second.main.getByText(ELSEWHERE)).toHaveCount(0);
        // Each beat of the newer player is one report; the old one sends none.
        expect(after.calls.progress - refused).toBeLessThanOrEqual(4);
      });
      await test.step('Continue here launches again: this device counts and the other stops', async () => {
        const launches = (await stored(request, token, COURSE_IDS.fire)).calls.launch;
        await first.button('Continue here').click();
        await expect.poll(() => first.isPaused()).toBe(false);
        expect((await stored(request, token, COURSE_IDS.fire)).calls.launch).toBe(launches + 1);
        await expect(second.main.getByText(ELSEWHERE)).toBeVisible({ timeout: 10_000 });
        await expect(first.main.getByText(ELSEWHERE)).toHaveCount(0);
      });
      expect(stray(device.problems), 'problems on the second device').toEqual([]);
    } finally {
      await device.close();
    }
  });
});
