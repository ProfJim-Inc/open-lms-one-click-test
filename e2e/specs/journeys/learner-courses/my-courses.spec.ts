import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';
import { BUSY_COURSES, COURSE_IDS, UNKNOWN_COURSE_ID } from '../../../mock-api/courses';
import { LearnerPage } from '../../../pages/learner-page';
import { stored } from '../../../helpers/learning';

const FIRST_PAGE = 25;
const NARROWEST = { width: 360, height: 740 };

test.describe('My courses', () => {
  test('shows every course with its kind and how far the learner is', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await learner.open();
    await expect(learner.heading('My courses')).toBeVisible();
    await expect(page).toHaveTitle('My courses · Open LMS');

    await test.step('the one already started is at the top, then what is still to do', async () => {
      await expect(learner.activeCourse).toContainText('Fire safety basics');
      await expect(learner.activeCourse).toContainText('Video · 1 min');
      await expect(learner.activeCourse).toContainText('In progress · 33%');
      await expect(learner.row('Lifting safely')).toContainText('Not started');
      await expect(learner.row('Code of conduct')).toContainText('Web page');
      await expect(learner.row('Giving feedback')).toContainText('Coach');
      await expect(learner.row('Welcome and induction')).toHaveCount(0);
    });
    await test.step('finished courses are one press away', async () => {
      await learner.showFinished();
      await expect(learner.row('Welcome and induction')).toContainText(/Completed \d+ \w+ 2026/);
      await expect(learner.row('Lifting safely')).toHaveCount(0);
    });
    await test.step('a completed course that was taken down is listed, but not a link', async () => {
      await expect(learner.row('Old expenses policy')).toContainText('No longer available');
      await expect(learner.row('Old expenses policy').getByRole('link')).toHaveCount(0);
    });
    await test.step('a course completed before it had content: done, with no kind', async () => {
      const row = learner.row('Manual handling');
      await expect(row).toContainText(/Completed \d+ \w+ 2026/);
      await expect(row).toContainText('No longer available');
      await expect(row).not.toContainText(/Video|Web page/);
      await expect(row.getByRole('link')).toHaveCount(0);
    });
    await test.step('to do and finished together are every course', async () => {
      const finished = await learner.courseList.getByRole('listitem').count();
      await learner.button('To do').click();
      await expect(learner.row('Lifting safely')).toBeVisible();
      expect((await learner.rows.count()) + finished).toBe(10);
    });
    await test.step('a row opens its course', async () => {
      await learner.courseLink('Lifting safely').click();
      await expect(learner.heading('Lifting safely')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/courses/${COURSE_IDS.lifting}$`));
    });
  });

  test('says so when the learner has no courses yet', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('new-learner');
    await learner.open();
    await expect(learner.main.getByText('No courses yet', { exact: true })).toBeVisible();
    await expect(learner.courseList).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('loads a page at a time and moves focus to the first course added', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    await signInAs('busy-learner');
    await learner.open();
    await expect(learner.rows).toHaveCount(FIRST_PAGE);

    await learner.button('Show more courses').click();
    await expect(learner.rows).toHaveCount(BUSY_COURSES);
    await expect(learner.courseLink(`Toolbox talk ${FIRST_PAGE + 1}`)).toBeFocused();
    await expect(
      page.getByRole('status').filter({ hasText: `Showing ${BUSY_COURSES} courses.` }),
    ).toHaveCount(1);
    await expect(learner.button('Show more courses')).toHaveCount(0);
  });

  test('reads well and fits on every screen', async ({ page, signInAs, isMobile }) => {
    const learner = new LearnerPage(page);
    await signInAs('busy-learner');
    if (isMobile) {
      await page.setViewportSize(NARROWEST);
    }
    await learner.open();
    await expect(learner.rows).toHaveCount(FIRST_PAGE);
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
    await expectTouchTarget(learner.courseLink('Toolbox talk 2'), 'a course row');
    await expectTouchTarget(learner.button('Show more courses'), 'Show more courses');
  });

  test('an address that is no course says so, with the way back', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    const response = await learner.openCourse(UNKNOWN_COURSE_ID);
    expect(response?.status()).toBe(200);
    await expect(learner.heading('This course does not exist')).toBeVisible();
    await expect(learner.backToCourses).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('a course the learner is not enrolled in says so, with the way back', async ({
    pageExpecting,
    signInAs,
  }) => {
    const page = await pageExpecting([]);
    const learner = new LearnerPage(page);
    await signInAs('new-learner');
    await learner.openCourse(COURSE_IDS.fire);
    await expect(learner.heading('You are not enrolled in this course')).toBeVisible();
    await expect(learner.backToCourses).toBeVisible();
    await expect(learner.main.getByText('Fire safety basics')).toHaveCount(0);
  });

  test('the page of a course completed before it had content shows it done, with nothing to start', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await learner.openCourse(COURSE_IDS.manualHandling);
    await expect(learner.heading('Manual handling')).toBeVisible();
    await expect(learner.completed).toBeVisible();
    await expect(learner.main.getByText('This course is no longer available.')).toBeVisible();
    await expect(learner.main.getByRole('button')).toHaveCount(0);
    await expect(learner.main).not.toContainText(/Video|Web page|completed once|completed when/);
    await expect(learner.backToCourses).toBeVisible();
    expect((await stored(request, token, COURSE_IDS.manualHandling)).calls.launch).toBe(0);
  });

  test('a signed-out visitor sees the sign-in page, not the list', async ({ page }) => {
    const learner = new LearnerPage(page);
    await learner.open();
    await expect(learner.heading('Sign in to keep learning')).toBeVisible();
    await expect(learner.courseList).toHaveCount(0);
  });
});
