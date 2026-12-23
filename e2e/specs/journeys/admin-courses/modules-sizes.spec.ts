import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { COURSES } from '../../../mock-api/courses-data';
import { MANY_MODULES } from '../../../mock-api/modules-data';
import { ModulesPage } from '../../../pages/modules-page';

const LONG = 240_000;
const OWN_SIZES = 'sets its own sizes';

test.skip(noMockApi, 'signs in through the mock API');

test('fifty modules and the longest names fit every size', async ({ page, signInAs, isMobile }) => {
  test.skip(isMobile, OWN_SIZES);
  test.setTimeout(LONG);
  const modules = new ModulesPage(page);
  const { courses } = modules;
  await signInAs('admin');
  await modules.open(COURSES.manyModules);
  await expect(modules.name(MANY_MODULES)).toBeAttached();
  await expect(courses.button('New module')).toBeDisabled();
  await expect(courses.main.getByText('A course holds up to 50 modules.')).toBeVisible();
  await atEverySize(page, async () => {
    await expect(modules.moduleRow(1).getByRole('button').first()).toBeVisible();
  });

  await courses.openCourse(COURSES.manyModules);
  await atEverySize(page, () => expect(courses.details).toBeVisible());
});

test('one of fifty modules is found by typing its name', async ({ page, signInAs }) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  await signInAs('admin');
  await modules.open(COURSES.manyModules);
  await modules.choose(modules.itemMenu('Page 2'), 'Move to another module');
  await courses.dialog.getByRole('button', { name: /^Module/ }).click();
  await page.getByRole('combobox', { name: 'Search' }).fill('Part 50');
  await courses.option('Module 50: Part 50').click();
  await courses.dialogButton('Move').click();
  await expect(modules.moduleRow(MANY_MODULES)).toContainText('Page 2');
});

test('the content page and its dialogs fit every size', async ({ page, signInAs, isMobile }) => {
  test.skip(isMobile, OWN_SIZES);
  test.setTimeout(LONG);
  const modules = new ModulesPage(page);
  const { courses } = modules;
  await signInAs('author');
  await modules.open(COURSES.divided);
  await modules.name(1).fill('Before you start');
  // While something is not saved, the way to save it stays on the screen.
  await atEverySize(page, () => expect(modules.next).toBeInViewport());

  await modules.addItemTo('Practice').click();
  await expect(courses.dialog.getByRole('listitem').first()).toBeVisible();
  await atEverySize(page, () => expect(courses.dialogButton('Cancel')).toBeInViewport());
  await courses.dialogButton('Cancel').click();

  await courses.startItem('Practice');
  await courses.dialog.getByRole('radio', { name: 'A video' }).check();
  await atEverySize(page, () => expect(courses.dialogButton('Add')).toBeInViewport());
});
