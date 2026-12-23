import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { change } from '../../../helpers/learning';
import { noMockApi } from '../../../helpers/mock-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { BUSY_COURSES } from '../../../mock-api/courses';
import { itemId, MODULE_COURSES } from '../../../mock-api/module-courses';
import { LearnerModulesPage } from '../../../pages/learner-modules-page';
import { LearnerPage } from '../../../pages/learner-page';

const LATE = 'Safe on site';
const MONTH = 'Your first month';
const ONLY_DRAFTS = 'Lifting and carrying';
const WEEK = 'Your first week';
const SHOWN_FIRST = 5;
const EVERY_SIZE = 180_000;
// An item that is done asks for its page again; leaving before the answer cancels that request.
const ITEM_REFRESH_LEFT = new RegExp(
  String.raw`^request failed: \S+/courses/${MODULE_COURSES.onSite}/items/[^/?]+\?_rsc=\S+ \(net::ERR_ABORTED\)$`,
);

test.skip(noMockApi, 'signs in through the mock API');

test('a learner follows learning paths, the most urgent one first', async ({
  page,
  context,
  signInAs,
  isMobile,
}) => {
  const learner = new LearnerPage(page);
  const steps = (title: string) => learner.path(title).getByRole('listitem');
  await signInAs('path-learner');
  await learner.open();

  await test.step('the next course of the late path is at the top', async () => {
    await expect(learner.activeCourse).toContainText('Working at height');
    await expect(learner.activeCourse).toContainText(/Due \w+ \d+.*Overdue/);
    await expect(learner.path(LATE)).toContainText(/0 of 2 done.*Due \w+ \d+.*Overdue/);
    await expect(steps(LATE)).toContainText(['Working at height', 'Data protection refresher']);
    await expectNoA11yViolations(page);
  });

  await test.step('a path with only drafts is not there, though its due date has passed', async () => {
    await expect(learner.path(MONTH)).toBeVisible();
    await expect(learner.path(ONLY_DRAFTS)).toHaveCount(0);
  });

  await test.step('a path shows what is left in order, with a day to be done by', async () => {
    await expect(learner.path(MONTH)).toContainText(/1 of 5 done.*Due \w+ \d+/);
    await expect(learner.path(MONTH)).not.toContainText('Overdue');
    await expect(steps(MONTH)).toHaveText([/^2Fire/, /^3Lifting/, /^4Code/, /^5Staff/]);
    await expect(learner.courseList.getByRole('listitem')).toHaveCount(1);
    await expect(learner.courseList).toContainText('Giving feedback');
  });

  await test.step('another course of a path can be made the active one', async () => {
    const lifting = steps(MONTH).filter({ hasText: 'Lifting safely' });
    const pick = lifting.getByRole('button', { name: /active/i });
    if (isMobile) {
      await expectTouchTarget(pick, 'make active');
      await expectTouchTarget(lifting.getByRole('link'), 'a course of a path');
    }
    await pick.click();
    await expect(learner.activeCourse).toContainText('Lifting safely');
  });

  await test.step('a course completed counts for its path', async () => {
    await steps(MONTH).filter({ hasText: 'Code of conduct' }).getByRole('link').click();
    await expect(learner.heading('Code of conduct')).toBeVisible();
    await Promise.all([context.waitForEvent('page'), learner.button(/^Open the page/).click()]);
    await expect(learner.completed).toBeVisible();
    await learner.backToCourses.click();
    await expect(learner.path(MONTH)).toContainText('2 of 5 done');
    await expect(steps(MONTH)).toHaveText([/^2Fire/, /^3Lifting/, /^5Staff/]);
    await learner.showFinished();
    await expect(learner.row('Code of conduct')).toContainText('Completed');
  });
});

test('a course made of modules counts for its path after its last item', async ({
  pageExpecting,
  context,
  signInAs,
}) => {
  const page = await pageExpecting([ITEM_REFRESH_LEFT]);
  const learner = new LearnerModulesPage(page);
  const finish = async (place: number) => {
    await learner.open(`/courses/${MODULE_COURSES.onSite}/items/${itemId('onSite', place)}`);
    await Promise.all([context.waitForEvent('page'), learner.button(/^Open the page/).click()]);
    await expect(learner.outline).toContainText(`${place} of 2 done`);
    await learner.open();
  };
  await signInAs('modules-path-learner');
  await learner.open();
  await expect(learner.activeCourse).toContainText('Safe on site');
  await expect(learner.path(WEEK)).toContainText(/0 of 2 done.*Overdue/);

  await finish(1);
  await expect(learner.activeCourse).toContainText('Safe on site');
  await expect(learner.path(WEEK)).toContainText(/0 of 2 done.*Overdue/);
  await expectNoA11yViolations(page);

  await finish(2);
  await expect(learner.path(WEEK)).toContainText('1 of 2 done');
  await expect(learner.activeCourse).toContainText('Your first day');
});

test('when paths cannot be read every course is still there', async ({
  page,
  signInAs,
  request,
}) => {
  const learner = new LearnerPage(page);
  await change(request, await signInAs('path-learner'), { action: 'paths-down' });
  await learner.open();
  await expect(learner.main.getByText(/Your learning paths could not load/)).toBeVisible();
  await expect(learner.path(LATE)).toHaveCount(0);
  await expect(learner.courseList).toContainText('Working at height');
  await expectNoA11yViolations(page);
});

test('paths fit every size, with the longest name and thirty courses', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.skip(isMobile, 'sets its own sizes');
  test.setTimeout(EVERY_SIZE);
  const learner = new LearnerPage(page);
  await signInAs('path-learner');
  await learner.open();
  await atEverySize(page, () => expect(learner.path(LATE)).toBeVisible());

  await signInAs('long-path-learner');
  await learner.open();
  const steps = learner.path(/^All about/).getByRole('listitem');
  await expect(steps).toHaveCount(SHOWN_FIRST);
  await learner.button(`Show all ${BUSY_COURSES} in this path`).click();
  await expect(steps).toHaveCount(BUSY_COURSES);
  await atEverySize(page, () => expect(steps.first()).toBeVisible());
});
