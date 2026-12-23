import { expect, test } from '../../../fixtures/test';
import { noMockApi } from '../../../helpers/mock-api';
import { expectSound } from '../../../helpers/sound';
import { COURSES } from '../../../mock-api/courses-data';
import { CoursesPage, COURSES_PATH } from '../../../pages/courses-page';

test.skip(noMockApi, 'signs in through the mock API');

test('the list can show only the courses with a SCORM package', async ({ page, signInAs }) => {
  const courses = new CoursesPage(page);
  await signInAs('author');
  await courses.open(`${COURSES_PATH}?type=scorm`);
  await expect(courses.course('Working at height')).toBeVisible();
  await expect(courses.course('Workplace podcasts')).toHaveCount(0);
  await expectSound(page);
});

test('a web page is called that in the list, the filter and the course, where it opens', async ({
  page,
  signInAs,
}) => {
  const courses = new CoursesPage(page);
  await signInAs('author');
  await courses.open(`${COURSES_PATH}?q=price`);
  await courses.button('Filters').click();
  await courses.filter('Type').click();
  await courses.option('Web page').click();
  await courses.dialogButton('Done').click();
  await expect(page).toHaveURL(/type=link/);
  await expect(courses.course('Handling price objections')).toContainText('Web page');

  await courses.openCourse(COURSES.link);
  await expect(courses.details.getByText('Web page')).toBeVisible();
  const name = courses.link('learn.example.org/price-objections (opens in a new tab)');
  await expect(name).toHaveAttribute('target', '_blank');
  await expect(name.locator('svg')).toBeVisible();
  await expect(courses.main.getByText(/Done when the learner says/)).toBeVisible();
  await expectSound(page);
});

test('a course of a type the page does not know is listed, opened and renamed', async ({
  page,
  signInAs,
}) => {
  const courses = new CoursesPage(page);
  await signInAs('author');

  await test.step('it is in the list with the others', async () => {
    await courses.open(`${COURSES_PATH}?q=Work`);
    await expect(courses.course('Working at height')).toBeVisible();
    await expect(courses.course('Workplace podcasts')).toBeVisible();
    await expect(courses.main.getByText('Another type').first()).toBeVisible();
    await expectSound(page);
  });

  await test.step('its page has a neutral line, and offers no upload', async () => {
    await courses.openCourse(COURSES.other);
    await expect(courses.details.getByText('Another type')).toBeVisible();
    await expect(courses.main.getByText('Something this page has no details for')).toBeVisible();
    await expect(courses.main.getByRole('link', { name: /package/ })).toHaveCount(0);
    await expectSound(page);
  });

  await test.step('its name can change, and what it opens is not asked for', async () => {
    await courses.link('Edit details').click();
    await expect(courses.field('Course name')).toBeVisible();
    await expect(courses.field('Address')).toHaveCount(0);
    await courses.field('Course name').fill('Podcasts at work');
    await courses.button('Save changes').click();
    await expect(courses.heading('Podcasts at work')).toBeVisible();
    await expect(courses.details.getByText('Another type')).toBeVisible();
  });
});
