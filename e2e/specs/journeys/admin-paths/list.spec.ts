import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { failPaths } from '../../../helpers/paths-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { BROKEN_REQUEST_ID } from '../../../mock-api/personas';
import { PathsPage, PATHS_PATH } from '../../../pages/paths-page';

const PAGE_SIZE = 24;
const EVERY_SIZE = 180_000;

test.skip(noMockApi, 'signs in through the mock API');

test('an admin finds a learning path beside the courses, and makes one', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const paths = new PathsPage(page);
  const { courses } = paths;
  await signInAs('admin');
  await courses.open();

  await test.step('it is the second tab of Courses', async () => {
    await paths.tab.click();
    await expect(courses.heading('Learning paths')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${PATHS_PATH}$`));
    await expect(paths.cards).toHaveCount(PAGE_SIZE);
    await expectSound(page);
    if (isMobile) {
      await expectTouchTarget(paths.search, 'search');
      await expectTouchTarget(courses.button('New path'), 'new path');
      await expectTouchTarget(courses.button('Next'), 'next page');
    }
  });

  await test.step('Next shows the rest and moves focus to them', async () => {
    await courses.button('Next').click();
    await expect(page).toHaveURL(/after=/);
    await expect(courses.main.getByRole('list', { name: 'Learning paths' })).toBeFocused();
    await expect(courses.button('Next')).toBeDisabled();
  });

  await test.step('a search that finds nothing offers a way out', async () => {
    await paths.search.fill('selling');
    await expect(paths.cards).toHaveCount(1);
    await expect(page).toHaveURL(/\?q=selling$/);
    await paths.search.fill('nothing like it');
    await expect(courses.main.getByText('No learning paths match')).toBeVisible();
    await expectSound(page);
    await courses.link('Clear search').click();
    await expect(paths.cards).toHaveCount(PAGE_SIZE);
    await expect(paths.search).toHaveValue('');
  });

  await test.step('a new path needs a name, then opens with no courses', async () => {
    await courses.button('New path').click();
    await expectSound(page);
    await courses.dialogButton('Make path').click();
    await expect(courses.dialog.getByText('Give the path a name, on one line.')).toBeVisible();
    await expect(courses.dialogField('Name')).toBeFocused();
    await courses.dialogField('Name').fill('First week at work');
    await courses.dialogField('Description').fill('Know your way around.');
    await courses.dialogButton('Make path').click();
    await expect(courses.heading('First week at work')).toBeVisible();
    await expect(paths.details.getByText('Know your way around.')).toBeVisible();
    await expect(courses.main.getByRole('list', { name: 'How to set up this path' })).toBeVisible();
    await expect(courses.main.getByText('Add a course first, then assign the path.')).toBeVisible();
    await expectSound(page);
  });
});

test('the list and its dialog fit every size', async ({ page, signInAs, isMobile }) => {
  test.skip(isMobile, 'sets its own sizes');
  test.setTimeout(EVERY_SIZE);
  const paths = new PathsPage(page);
  await signInAs('admin');
  await paths.open();
  await atEverySize(page, () => expect(paths.courses.button('New path')).toBeInViewport());
  await paths.courses.button('New path').click();
  await atEverySize(page, () => expect(paths.courses.dialogButton('Make path')).toBeInViewport());
});

test('when paths cannot be read the page says why and tries again', async ({
  page,
  signInAs,
  request,
}) => {
  const paths = new PathsPage(page);
  const { main } = paths.courses;
  const token = await signInAs('admin');
  await failPaths(request, token, 'broken');
  await paths.open();
  await expect(main.getByText(BROKEN_REQUEST_ID)).toBeVisible();
  await expectSound(page);
  await failPaths(request, token, null);
  await paths.courses.button('Try again').click();
  await expect(paths.cards).toHaveCount(PAGE_SIZE);
});
