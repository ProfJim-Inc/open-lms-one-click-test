import { devices, expect, test } from '@playwright/test';
import { CoursesPage } from '../pages/courses-page';
import { LearnerModulesPage as LearnerModules } from '../pages/learner-modules-page';
import * as C from './parts/courses';
import { adminAgain } from './parts/kept';
import * as L from './parts/lessons';
import * as P from './parts/people';
import { bothSizes } from './parts/pictures';
import * as R from './parts/roles';
import { makeSafetyCourse, SAFETY, SafetyLearner } from './parts/safety-course';
import * as U from './parts/undivided';

const ON_PHONE: P.Someone = { first: 'Paula', last: 'Novak', email: 'paula.novak@example.test' };
const WAYS = [
  { name: 'Chromium', engine: 'chromium', who: P.LEARNER, looks: 'Desktop Chrome', prefs: {} },
  { name: 'A phone', engine: 'chromium', who: ON_PHONE, looks: 'Pixel 7', prefs: {} },
  ...P.OTHER_BROWSERS,
] as const;

// Runs after install.spec.ts, which makes the first admin and most of these people.
test('the admin makes a course of two modules with every kind of item', async ({ browser }) => {
  const admin = await adminAgain(browser);
  await R.addPerson(admin, ON_PHONE);
  await makeSafetyCourse(admin);
  for (const { who } of WAYS) {
    await C.enrol(admin, SAFETY, who);
  }
  expect(P.problems).toEqual([]);
});

test('a course from before modules works as it did, a page and a SCORM package', async ({
  browser,
}) => {
  const admin = await adminAgain(browser);
  const learner = await P.browserFor(browser, P.LEARNER);
  const see = new LearnerModules(learner);
  const pageId = await U.makeOldPage(admin);
  const scormId = await U.makeOldScorm(admin);
  await U.expectUndivided(admin, pageId, true);
  await U.expectUndivided(admin, scormId, true);
  await C.enrol(admin, U.OLD_PAGE, P.LEARNER);
  await C.enrol(admin, U.OLD_SCORM, P.LEARNER);

  await P.signIn(learner, P.LEARNER, '/courses');
  await L.openFromMyCourses(learner, U.OLD_PAGE);
  await expect(see.outline).toHaveCount(0);
  await expect(see.next).toHaveCount(0);
  const [tab] = await Promise.all([
    learner.context().waitForEvent('page'),
    see.button(/^Open the page/).click(),
  ]);
  await tab.close();
  await L.finishBy(learner, () => see.button('I have finished').click());
  await bothSizes(learner, 'undivided-page-done');

  await L.readHalf(learner, U.OLD_SCORM, 'undivided-scorm');
  await expect(see.outline).toHaveCount(0);
  await see.button('Close the course').click();
  await L.carryOnAndFinish(learner, U.OLD_SCORM);
  await C.expectCompleted(admin, U.OLD_PAGE, P.LEARNER);
  await C.expectCompleted(admin, U.OLD_SCORM, P.LEARNER);
  await U.expectFixed(admin, scormId);
  expect(P.problems).toEqual([]);
});

for (const { name, engine, who, looks, prefs } of WAYS) {
  test(`${name}: every item in another order, and the course is done with the last one`, async ({
    browser,
    playwright,
  }) => {
    const own = await playwright[engine].launch({ firefoxUserPrefs: prefs });
    const page = await P.browserFor(own, who, devices[looks]);
    const isPhone = who === ON_PHONE;
    if (isPhone) {
      await page.setViewportSize(P.PHONE);
    }
    const learner = new SafetyLearner(page, who.first, isPhone);
    await P.signIn(page, who, '/courses');
    await test.step('starts with SCORM and stops half way', () => learner.startsWithScorm());
    await test.step('reads the page', () => learner.readsThePage());
    await test.step('comes back to the same place', () => learner.comesBackToScorm());
    await test.step('does the cmi5 package', () => learner.doesCmi5());
    await test.step('is not done yet', () => learner.isNotDoneYet());
    const admin = await adminAgain(browser);
    await C.openCourse(admin, SAFETY);
    const row = new CoursesPage(admin).learners.getByRole('row').filter({ hasText: P.nameOf(who) });
    await expect(row).toContainText('75% done');
    await expect(row).not.toContainText('Completed');
    await test.step('watches the video last', () => learner.watchesTheVideo());
    await test.step('is done', () => learner.isDone());
    await C.expectCompleted(admin, SAFETY, who);
    await bothSizes(admin, `${who.first}-seen-by-admin`);
    await own.close();
    expect(P.problems).toEqual([]);
  });
}
