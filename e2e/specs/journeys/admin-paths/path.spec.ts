import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { failPaths } from '../../../helpers/paths-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { CROWDED_COURSES, PATHS } from '../../../mock-api/learning-paths-data';
import { PathsPage, PATHS_PATH } from '../../../pages/paths-page';

const COACH = 'Giving feedback with a coach';
const PRIVACY = 'Data privacy';
const PRICE = 'Handling price objections';
const EVERY_SIZE = 240_000;

test.skip(noMockApi, 'signs in through the mock API');

test('an admin fills a path with courses, puts them in order and deletes it', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const paths = new PathsPage(page);
  const { courses } = paths;
  const search = courses.dialog.getByRole('searchbox', { name: 'Search courses by title' });
  await signInAs('admin');
  await paths.openPath(PATHS.empty);
  const hidden = courses.main.getByText(/^Learners do not see this path/);
  await expect(courses.main.getByRole('list', { name: 'How to set up this path' })).toBeVisible();
  await expect(hidden).toHaveCount(0);

  await test.step('courses go in together, in the order they were chosen', async () => {
    await courses.button('Add courses').click();
    for (const title of [PRIVACY, COACH, PRICE]) {
      await search.fill(title);
      await courses.dialog.getByRole('checkbox', { name: title }).check();
    }
    await expect(courses.dialog.getByText('3 courses chosen')).toBeVisible();
    await expectSound(page);
    await courses.dialogButton('Add 3 courses').click();
    await expect(courses.main.getByText('3 courses added.')).toBeVisible();
    await paths.expectCourses([PRIVACY, COACH, PRICE]);
    await expect(hidden).toHaveCount(0);
    await expectSound(page);
  });

  await test.step('a course that is in already cannot be chosen twice', async () => {
    await courses.button('Add courses').click();
    await search.fill(PRIVACY);
    await expect(courses.dialog.getByRole('checkbox', { name: PRIVACY })).toBeDisabled();
    await courses.dialogButton('Cancel').click();
  });

  await test.step('the menu moves a course and says where it is now', async () => {
    if (isMobile) {
      await expectTouchTarget(paths.menu(PRICE), 'the menu of a course');
    }
    await paths.choose(PRICE, 'Move up');
    await expect(courses.main.getByText(`${PRICE} is now 2 of 3.`)).toBeAttached();
    await expect(paths.menu(PRICE)).toBeFocused();
    await paths.choose(PRIVACY, 'Move down');
    await paths.expectCourses([PRICE, PRIVACY, COACH]);
  });

  await test.step('a course is taken out only after a question', async () => {
    await paths.choose(PRIVACY, 'Remove from path');
    await expectSound(page);
    await paths.saving(() => courses.confirm('Remove').click());
    await paths.expectCourses([PRICE, COACH]);
  });

  await test.step('it is all still there after a reload', async () => {
    await page.reload();
    await paths.expectCourses([PRICE, COACH]);
  });

  await test.step('its name is changed', async () => {
    await paths.pathAction('Edit details');
    await courses.dialogField('Name').fill('Starting in the store');
    await courses.dialogButton('Save changes').click();
    await expect(courses.heading('Starting in the store')).toBeVisible();
  });

  await test.step('it is deleted after a question', async () => {
    await paths.pathAction('Delete path');
    await expectSound(page);
    await courses.confirm('Delete').click();
    await expect(page).toHaveURL(new RegExp(`${PATHS_PATH}$`));
    await paths.search.fill('Starting in the');
    await expect(courses.main.getByText('No learning paths match')).toBeVisible();
  });
});

async function boxOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error('it is not on the page');
  }
  return box;
}

/** Drags with the mouse and stops over a row, so that the page draws where it would land. */
async function dragOver(page: Page, grip: Locator, target: Locator, share: number): Promise<void> {
  const [from, to] = [await boxOf(grip), await boxOf(target)];
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + from.width, to.y + to.height * share, { steps: 8 });
  await expect(page.locator('[data-lifted]')).toHaveCount(1);
}

test('courses are dragged into order with the mouse, and Escape puts one back', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.skip(isMobile, 'a phone has the menus instead');
  const paths = new PathsPage(page);
  // High enough for the whole path, so that nothing scrolls while it is dragged.
  await page.setViewportSize({ width: 1280, height: 1100 });
  await signInAs('admin');
  await paths.openPath(PATHS.leading);
  const start = await paths.courseTitles();
  const [first = '', second = '', third = ''] = start;

  await dragOver(page, paths.grip(first), paths.row(third), 0.9);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-lifted]')).toHaveCount(0);
  await page.mouse.up();
  await paths.expectCourses(start);

  await dragOver(page, paths.grip(first), paths.row(third), 0.9);
  await paths.saving(() => page.mouse.up());
  await paths.expectCourses([second, third, first]);
  await expect(paths.courses.main.getByText(`${first} is now 3 of 3.`)).toBeAttached();
  await page.reload();
  await paths.expectCourses([second, third, first]);
});

test('a move that could not be saved is put back and said', async ({ page, signInAs, request }) => {
  const paths = new PathsPage(page);
  const token = await signInAs('admin');
  await paths.openPath(PATHS.leading);
  const start = await paths.courseTitles();
  await failPaths(request, token, 'broken');
  await paths.choose(start[0] ?? '', 'Move down');
  await expect(paths.courses.main.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
  await paths.expectCourses(start);
  await expectSound(page);
});

test('a path that is not there says so', async ({ page, signInAs }) => {
  const paths = new PathsPage(page);
  await signInAs('admin');
  await paths.openPath('77777777-7777-4777-8777-999999999999');
  await expect(paths.courses.heading('This learning path does not exist')).toBeVisible();
  await expectSound(page);
  await paths.courses.link('Back to learning paths').click();
  await expect(paths.courses.heading('Learning paths')).toBeVisible();
});

for (const { width, height, small } of [
  { width: 844, height: 390, small: true },
  { width: 390, height: 844, small: true },
  { width: 1440, height: 900, small: false },
]) {
  test(`at ${width} x ${height} the path shows its ${small ? 'small' : 'big'} picture`, async ({
    page,
    signInAs,
    isMobile,
  }) => {
    test.skip(isMobile, 'sets its own size');
    const paths = new PathsPage(page);
    await page.setViewportSize({ width, height });
    await signInAs('admin');
    await paths.openPath(PATHS.sales);
    await expect(small ? paths.thumb : paths.cover).toBeVisible();
    await expect(small ? paths.cover : paths.thumb).toBeHidden();
  });
}

test('thirty courses and the longest name fit every size', async ({ page, signInAs, isMobile }) => {
  test.skip(isMobile, 'sets its own sizes');
  test.setTimeout(EVERY_SIZE);
  const paths = new PathsPage(page);
  await signInAs('admin');
  await paths.openPath(PATHS.crowded);
  await expect(paths.rows).toHaveCount(CROWDED_COURSES);
  await atEverySize(page, () => expect(paths.details).toBeVisible());
  await paths.openPath(PATHS.longName);
  await atEverySize(page, () => expect(paths.details).toBeVisible());
  await paths.courses.button('Add courses').click();
  await atEverySize(page, () => expect(paths.courses.dialogButton('Cancel')).toBeInViewport());
});
