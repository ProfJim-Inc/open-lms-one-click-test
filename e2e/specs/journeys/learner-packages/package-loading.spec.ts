import { type Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { COURSE_IDS } from '../../../mock-api/courses';
import { PackagePage } from '../../../pages/package-page';

const LOADING = 'The course is loading.';

/** Keeps the lesson's page from arriving until the returned function is called. */
async function holdLesson(page: Page): Promise<() => void> {
  let letGo = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  await page.route(/\/__packages\/[^/]+\/(?:scorm|cmi5)(?:\?|$)/, async (route) => {
    await held;
    await route.continue();
  });
  return () => letGo();
}

for (const [standard, course] of [
  ['SCORM', COURSE_IDS.chemicals],
  ['cmi5', COURSE_IDS.ladders],
] as const) {
  test(`${standard} on a slow connection: says it is loading, and nothing moves once it is there`, async ({
    page,
    signInAs,
  }) => {
    const learner = new PackagePage(page);
    await signInAs('package-learner');
    await learner.openCourse(course);
    const letGo = await holdLesson(page);
    await learner.button('Start the course').click();
    await expect(learner.main.getByRole('status').filter({ hasText: LOADING })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
    const before = await learner.frame.boundingBox();
    letGo();
    await learner.inLesson('Read on').waitFor();
    await expect(learner.note(LOADING)).toHaveCount(0);
    expect(await learner.frame.boundingBox()).toEqual(before);
  });
}

test('a lesson that does not come says so after a while, with a way out', async ({
  page,
  signInAs,
}) => {
  const learner = new PackagePage(page);
  await signInAs('package-learner');
  await learner.openCourse(COURSE_IDS.chemicals);
  const letGo = await holdLesson(page);
  await learner.button('Start the course').click();
  const late = learner.note(/taking longer than usual to load/);
  await expect(late).toBeVisible({ timeout: 15_000 });
  await expect(learner.note(LOADING)).toHaveCount(0);
  await expect(learner.button('Close the course')).toBeEnabled();
  await expectNoA11yViolations(page);
  letGo();
  await learner.inLesson('Read on').waitFor();
  await expect(late).toHaveCount(0);
});
