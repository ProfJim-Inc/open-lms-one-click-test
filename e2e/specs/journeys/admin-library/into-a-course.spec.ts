import { expect, test } from '../../../fixtures/test';
import { controlLibrary } from '../../../helpers/library-api';
import { noMockApi } from '../../../helpers/mock-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { CoursesPage } from '../../../pages/courses-page';
import { LibraryPage } from '../../../pages/library-page';
import { ModulesPage } from '../../../pages/modules-page';

const TITLE = 'Closing a deal over the phone';
const ADDRESS = 'https://learn.example.org/closing';

test.skip(noMockApi, 'signs in through the mock API');

test('an author puts an item in the library, and from there in a course', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const library = new LibraryPage(page);
  const modules = new ModulesPage(page);
  const { courses } = modules;
  await signInAs('author');

  await test.step('the item goes in the library', async () => {
    await library.open();
    await library.button('Add to library').click();
    await library.field('Link').fill(ADDRESS);
    await library.field('Title').fill(TITLE);
    await library.dialogButton('Add to library').click();
    await expect(library.cards.first()).toContainText(TITLE);
  });

  await test.step('it is first in the list of a new item, and goes in the module', async () => {
    await courses.startCourse('Selling by phone');
    await courses.button('Add item to Untitled').click();
    const rows = courses.dialog.getByRole('listitem');
    await expect(rows.first()).toContainText(TITLE);
    await expect(courses.dialog.getByText('Coach', { exact: true })).toHaveCount(0);
    const add = courses.dialogButton(`Add ${TITLE}`);
    if (isMobile) {
      await expectTouchTarget(add, 'add');
    }
    await expectSound(page);
    await add.click();
    await expect(courses.dialog.getByText(`${TITLE} added to Untitled.`)).toBeVisible();
    await courses.dialogButton('Done').click();
    await modules.expectOutline([['Untitled', TITLE]]);
  });

  await test.step('another one is found by its title', async () => {
    await modules.addFromLibrary('Our pricing page');
    await modules.expectOutline([['Untitled', TITLE, 'Our pricing page']]);
  });

  await test.step('the course is published with both', async () => {
    await courses.toPreview('Selling by phone');
    await courses.button('Publish course').click();
    await expect(courses.heading('Your course is live')).toBeVisible();
    await courses.button('Open the course page').click();
    await expect(courses.main.getByText(TITLE)).toBeVisible();
    await expect(courses.main.getByText('Our pricing page')).toBeVisible();
  });
});

test('the search is still there after a look at the other tab', async ({ page, signInAs }) => {
  const courses = new CoursesPage(page);
  const { dialog } = courses;
  const search = dialog.getByRole('searchbox', { name: 'Search the library' });
  await signInAs('author');
  await courses.startCourse('Selling by phone');
  await courses.button('Add item to Untitled').click();
  await search.fill('Our pricing page');
  await expect(dialog.getByRole('listitem')).toHaveCount(1);

  await dialog.getByRole('tab', { name: 'New link or file' }).click();
  await expect(courses.dialogField('Address')).toBeVisible();
  await expect(search).toBeHidden();

  await dialog.getByRole('tab', { name: 'From library' }).click();
  await expect(search).toHaveValue('Our pricing page');
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
});

test('a library that cannot be loaded says so, and an item can still be typed', async ({
  page,
  request,
  signInAs,
}) => {
  const courses = new CoursesPage(page);
  const token = await signInAs('admin');
  await controlLibrary(request, token, { op: 'fail', on: true });
  await courses.startCourse('Selling by phone');
  await courses.button('Add item to Untitled').click();
  await expect(courses.dialog.getByRole('alert')).toContainText('could not be loaded');
  await expectSound(page);
  await courses.dialog.getByRole('tab', { name: 'New link or file' }).click();
  await expect(courses.dialogField('Address')).toBeVisible();
});

test('an item that left the library meanwhile is named, and the rest can be saved', async ({
  page,
  request,
  signInAs,
}) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  const token = await signInAs('author');
  await courses.startCourse('Selling by phone');
  await modules.addFromLibrary('Our pricing page');
  await controlLibrary(request, token, { op: 'empty' });
  await courses.toPreview('Selling by phone');
  await courses.button('Save as draft').click();
  await expect(
    courses.main.getByText(/“Our pricing page” is no longer in the library/),
  ).toBeVisible();
  await expectSound(page);

  await courses.button('Back').click();
  await modules.choose(modules.itemMenu('Our pricing page'), 'Remove');
  await courses.addPage(ADDRESS, 'Untitled', TITLE);
  await courses.toPreview('Selling by phone');
  await courses.button('Save as draft').click();
  await expect(courses.main.getByText(/Course saved as a draft/)).toBeVisible();
});
