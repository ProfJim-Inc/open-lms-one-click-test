import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { stored } from '../../../helpers/learning';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { COURSE_IDS } from '../../../mock-api/courses';
import { LearnerPage } from '../../../pages/learner-page';

test.describe('a coach course', () => {
  test('says it cannot be opened here yet, with nothing to start', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.feedback);
    await expect(learner.heading('Giving feedback')).toBeVisible();

    await test.step('a notice of its own, not the one for a course that is gone', async () => {
      await expect(learner.message('This course cannot be opened here yet')).toBeVisible();
      await expect(learner.main).toContainText('You are still enrolled');
      await expect(learner.main).not.toContainText('no longer available');
    });
    await test.step('nothing to press, and nothing started', async () => {
      await expect(learner.main.getByRole('button')).toHaveCount(0);
      expect((await stored(request, token, COURSE_IDS.feedback)).calls.launch).toBe(0);
      expect((await stored(request, token, COURSE_IDS.feedback)).attempt).toBeNull();
    });
    await test.step('reads well and fits the screen', async () => {
      await expectNoA11yViolations(page);
      await expectNoHorizontalOverflow(page);
    });
  });

  test('is refused by the launch a page or a video uses, and nothing starts', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.feedback);
    const launch = await page.request.post(
      `/learner-api/me/courses/${COURSE_IDS.feedback}/launch`,
      { headers: { origin: new URL(page.url()).origin } },
    );
    expect(launch.status()).toBe(409);
    expect((await stored(request, token, COURSE_IDS.feedback)).attempt).toBeNull();
  });
});
