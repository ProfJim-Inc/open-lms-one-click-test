import { expect, test } from '../../../fixtures/test';
import { controlCourses } from '../../../helpers/courses-api';
import { noMockApi } from '../../../helpers/mock-api';
import { EDGE_SIZES, SIZES } from '../../../helpers/sizes';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { OWN_PICTURE, PICTURED } from '../../../mock-api/courses-data';
import { BROKEN_REQUEST_ID } from '../../../mock-api/personas';
import { CoursesPage, COURSES_PATH } from '../../../pages/courses-page';

const PAGE_SIZE = 24;

test.skip(noMockApi, 'signs in through the mock API');

test('an admin finds a course by paging, searching and filtering', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const courses = new CoursesPage(page);
  await signInAs('admin');
  await courses.open();

  await test.step('the first page is full, sound and easy to tap', async () => {
    await expect(courses.heading('Your courses')).toBeVisible();
    await expect(courses.cards).toHaveCount(PAGE_SIZE);
    await expectSound(page);
    if (isMobile) {
      await expectTouchTarget(courses.search, 'search');
      await expectTouchTarget(courses.button('New course'), 'new course');
      await expectTouchTarget(courses.button('Next'), 'next page');
    }
  });

  await test.step('every card draws a picture that loaded: the course’s own, else a default one', async () => {
    const pictures = courses.cards.locator('img');
    const loaded = () =>
      pictures.evaluateAll(
        (all: HTMLImageElement[]) => all.filter((one) => one.naturalWidth > 0).length,
      );
    await expect.poll(loaded).toBe(PAGE_SIZE);
    await expect(courses.course(PICTURED.title).locator('img')).toHaveAttribute('src', OWN_PICTURE);
    const defaults = await pictures.evaluateAll((all: HTMLImageElement[]) =>
      all.map((one) => one.getAttribute('src') ?? '').filter((src) => src.endsWith('.webp')),
    );
    expect(defaults).toHaveLength(PAGE_SIZE - 1);
    expect(new Set(defaults).size, 'more than one default picture is in use').toBeGreaterThan(1);
  });

  await test.step('Next shows the rest and moves focus to them; Previous goes back', async () => {
    const first = await courses.cards.first().getAttribute('href');
    await courses.button('Next').click();
    await expect(page).toHaveURL(/after=/);
    await expect(courses.cards.first()).not.toHaveAttribute('href', first ?? '');
    await expect(courses.main.getByRole('list', { name: 'Courses' })).toBeFocused();
    await courses.button('Previous').click();
    await expect(courses.cards.first()).toHaveAttribute('href', first ?? '');
  });

  await test.step('typing searches, and the address can be shared', async () => {
    await courses.search.fill('price');
    await expect(courses.cards).toHaveCount(1);
    await expect(page).toHaveURL(/\?q=price$/);
    await expect(courses.course('Handling price objections')).toContainText(/Web page\s*Published/);
  });

  await test.step('nothing found says so and offers a way out', async () => {
    await courses.button('Filters').click();
    await courses.filter('Status').click();
    await courses.option('Draft').click();
    await expectSound(page);
    await courses.dialogButton('Done').click();
    await expect(courses.main.getByText('No courses match')).toBeVisible();
    await expectSound(page);
    await courses.link('Clear search and filters').click();
    await expect(courses.cards).toHaveCount(PAGE_SIZE);
    await expect(courses.search).toHaveValue('');
  });

  await test.step('the same courses as rows', async () => {
    await courses.button('Filters').click();
    await courses.dialog.getByRole('tab', { name: 'List' }).click();
    await courses.dialogButton('Done').click();
    // A table on a wide screen, a list on a phone. Only one is drawn.
    const table = courses.main.getByRole('table', { name: 'Courses' });
    await expect(isMobile ? courses.cards.first() : table).toBeVisible();
    await expect(page).toHaveURL(/view=list/);
    await expectSound(page);
  });
});

test('courses are grouped by category', async ({ page, signInAs, request, isMobile }) => {
  const courses = new CoursesPage(page);
  await controlCourses(request, await signInAs('admin'), { op: 'file' });
  await courses.open();
  const sales = courses.main.getByRole('region', { name: 'Sales' });
  await expect(sales.getByRole('listitem').filter({ visible: true })).toHaveCount(isMobile ? 4 : 3);
  await expectSound(page);
  await sales.getByRole('link', { name: 'See all: Sales' }).click();
  await expect(page).toHaveURL(/\?category=Sales$/);
  await expect(courses.course('Handling price objections')).toBeVisible();
  await expect(courses.course('Fire safety, part 1')).toHaveCount(0);
});

test('the list fits every size', async ({ page, signInAs, isMobile }) => {
  test.skip(isMobile, 'sets its own sizes');
  test.slow();
  const courses = new CoursesPage(page);
  await signInAs('admin');
  for (const { name, width, height } of [...SIZES, ...EDGE_SIZES]) {
    await test.step(name, async () => {
      await page.setViewportSize({ width, height });
      await courses.open();
      await expect(courses.button('New course')).toBeInViewport();
      await expectSound(page);
      await courses.open(`${COURSES_PATH}?view=list`);
      await expectSound(page);
    });
  }
});

test('when courses cannot be read the page says why and tries again', async ({
  page,
  signInAs,
  request,
}) => {
  const courses = new CoursesPage(page);
  const token = await signInAs('admin');
  await controlCourses(request, token, { op: 'fail', mode: 'broken' });
  await courses.open();
  await expect(courses.main.getByText('Courses could not be shown')).toBeVisible();
  await expect(courses.main.getByText(BROKEN_REQUEST_ID)).toBeVisible();
  await expectSound(page);
  await controlCourses(request, token, { op: 'fail', mode: null });
  await courses.button('Try again').click();
  await expect(courses.cards).toHaveCount(PAGE_SIZE);
});
