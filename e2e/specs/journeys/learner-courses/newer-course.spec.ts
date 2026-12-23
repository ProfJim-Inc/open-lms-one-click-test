import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { NEWER_COURSE_ID } from '../../../mock-api/courses';
import { LearnerPage } from '../../../pages/learner-page';

test('a course of a type the page does not know leaves the others alone', async ({
  page,
  signInAs,
}) => {
  const learner = new LearnerPage(page);
  await signInAs('newer-api');

  await test.step('My courses lists it with the rest', async () => {
    await learner.open();
    await expect(learner.rows).toHaveCount(2);
    await expect(learner.row('Workplace podcasts')).toContainText('Course');
    await expect(learner.row('Fire safety basics')).toContainText('Video');
    await expectNoA11yViolations(page);
  });

  await test.step('its page says it cannot be opened here yet', async () => {
    await learner.openCourse(NEWER_COURSE_ID);
    await expect(learner.heading('Workplace podcasts')).toBeVisible();
    await expect(learner.message('This course cannot be opened here yet')).toBeVisible();
    await expect(learner.main.getByRole('button')).toHaveCount(0);
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
  });
});
