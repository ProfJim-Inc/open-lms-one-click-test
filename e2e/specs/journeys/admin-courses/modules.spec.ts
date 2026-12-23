import type { Locator } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { controlCourses, courseRequests } from '../../../helpers/courses-api';
import { noMockApi } from '../../../helpers/mock-api';
import { packagesSeen } from '../../../helpers/packages-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { aZip, CMI5, SCORM } from '../../../helpers/zip-files';
import { COURSES } from '../../../mock-api/courses-data';
import { DIVIDED as D } from '../../../mock-api/modules-data';
import { ModulesPage } from '../../../pages/modules-page';
import { PackageUploadPage } from '../../../pages/package-upload-page';

const SITE = 'https://learn.example.org';
const LESSON = 'Working at height, the basics';
const MENU_ENTRIES = 8;

test.skip(noMockApi, 'signs in through the mock API');

test('an author makes a course of two modules, puts them in order and saves it', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  await signInAs('author');
  await courses.startCourse('Sales onboarding');

  await test.step('modules are named and filled where they stand', async () => {
    await modules.name(1).fill('Practice');
    await courses.addPage(`${SITE}/role-plays`, 'Practice', 'Role plays');
    await courses.button('New module').click();
    await expect(modules.name(2)).toBeFocused();
    await page.keyboard.type('The basics');
    await courses.addPage(`${SITE}/welcome`, 'The basics', 'Welcome');
    await courses.addPage(`${SITE}/tour`, 'The basics', 'The tour');
    await modules.expectOutline([
      ['Practice', 'Role plays'],
      ['The basics', 'Welcome', 'The tour'],
    ]);
    if (isMobile) {
      await expectTouchTarget(modules.itemMenu('Welcome'), 'the menu of an item');
      await expectTouchTarget(modules.moduleMenu(1, 'Practice'), 'the menu of a module');
      await expectTouchTarget(modules.name(1), 'the name of a module');
      await expectTouchTarget(modules.addItemTo('Practice'), 'add item');
    }
    await expectSound(page);
  });

  await test.step('the menus put them in order', async () => {
    await modules.choose(modules.moduleMenu(2, 'The basics'), 'Move up');
    await modules.choose(modules.itemMenu('The tour'), 'Move up');
    await modules.choose(modules.itemMenu('Welcome'), 'Move to another module');
    await expectSound(page);
    await courses.dialogButton('Move').click();
    await modules.expectOutline([
      ['The basics', 'The tour'],
      ['Practice', 'Role plays', 'Welcome'],
    ]);
  });

  await test.step('the preview and the course show the same', async () => {
    const curriculum = courses.main.getByRole('region', { name: 'Curriculum' });
    await courses.toPreview('Sales onboarding');
    await expect(curriculum.getByRole('heading')).toHaveText([/The basics$/, /Practice$/]);
    await expectSound(page);
    await courses.button(/^Save/).click();
    await expect(courses.main.getByText(/Course saved as a draft/)).toBeVisible();
    await expect(curriculum.getByRole('heading')).toHaveText([/The basics$/, /Practice$/]);
    await expect(curriculum.getByRole('link')).toHaveText(['The tour', 'Role plays', 'Welcome']);
    await expectSound(page);
  });
});

test('the content of a course is changed with the keyboard alone', async ({ page, signInAs }) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  /** Opens the menu that has the focus and goes down to an entry. */
  const press = async (menu: Locator, entry: string) => {
    const wanted = page.getByRole('menuitem', { name: entry, exact: true });
    await expect(menu).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    for (let step = 0; step < MENU_ENTRIES; step += 1) {
      if (await wanted.evaluate((one) => one === document.activeElement)) {
        break;
      }
      await page.keyboard.press('ArrowDown');
    }
    await expect(wanted).toBeFocused();
    await page.keyboard.press('Enter');
  };
  await signInAs('author');
  await courses.openCourse(COURSES.divided);
  await courses.link('Edit content').click();
  await modules.itemMenu(D.tour).focus();
  await press(modules.itemMenu(D.tour), 'Move up');
  await press(modules.itemMenu(D.tour), 'Move to another module');
  await courses.dialogButton('Move').press('Enter');
  await expect(modules.itemMenu(D.tour)).toBeFocused();
  await expect(courses.main.getByText(`${D.tour} is now item 2 of 2 in Practice.`)).toBeAttached();
  await modules.expectOutline([
    [D.basics, D.welcome],
    [D.practice, D.lab, D.tour],
  ]);
  await modules.next.press('Enter');
  await expect(courses.heading('Preview and publish')).toBeVisible();
});

test('what people have opened keeps its type, and can be renamed', async ({ page, signInAs }) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  await signInAs('author');
  await modules.open(COURSES.divided);
  await modules.choose(modules.itemMenu(D.welcome), 'Change');
  await expect(courses.dialog.getByRole('radio', { name: 'A video' })).toBeDisabled();
  await expect(courses.dialog.getByText(/it stays what it is/)).toBeVisible();
  await expectSound(page);
  await courses.dialogField('Title').fill('Welcome');
  await courses.dialogButton('Save').click();
  await expect(modules.itemMenu('Welcome')).toBeFocused();
});

test('changes outlive a reload, and are left behind only after a question', async ({
  page,
  signInAs,
}) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  await signInAs('author');
  await modules.open(COURSES.divided);
  await modules.name(1).fill('Before you start');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await expect(courses.main.getByText(/is back as you left it/)).toBeVisible();
  await expect(modules.name(1)).toHaveValue('Before you start');
  await expectSound(page);

  await courses.link('Cancel').click();
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('Leave without saving?');
  await question.getByRole('button', { name: 'Leave' }).click();
  await expect(courses.heading('Joining the team')).toBeVisible();
  await courses.link('Edit content').click();
  await expect(modules.name(1)).toHaveValue(D.basics);
});

test('someone else saves first: both changes are kept, and nothing is saved unseen', async ({
  page,
  request,
  signInAs,
}) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  const token = await signInAs('author');
  await modules.open(COURSES.divided);
  await modules.name(1).fill('Before you start');
  const theirs = 'Added meanwhile';
  await controlCourses(request, token, { op: 'add_module', id: COURSES.divided, title: theirs });
  await modules.next.click();
  await expect(courses.main.getByRole('alert')).toContainText('Someone else changed this course');
  const both = [['Before you start', D.welcome, D.tour], [D.practice, D.lab], [theirs]] as const;
  await modules.expectOutline(both);
  await expectSound(page);

  await modules.next.click();
  await expect(courses.heading('Preview and publish')).toBeVisible();
  await modules.open(COURSES.divided);
  await modules.expectOutline(both);
});

test('a save that fails says so, and the next one works', async ({ page, request, signInAs }) => {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  const token = await signInAs('author');
  await modules.open(COURSES.divided);
  await modules.choose(modules.itemMenu(D.lab), 'Remove');
  await courses.confirm('Remove').click();
  await controlCourses(request, token, { op: 'fail', mode: 'broken' });
  await modules.next.click();
  await expect(courses.main.getByRole('alert')).toContainText('Something went wrong on our side');
  await modules.expectOutline([[D.basics, D.welcome, D.tour], [D.practice]]);
  await expectSound(page);
  await controlCourses(request, token, { op: 'fail', mode: null });
  await modules.next.click();
  await expect(courses.heading('Preview and publish')).toBeVisible();
  const saves = (await courseRequests(request, token)).filter((line) => line.startsWith('PUT'));
  expect(saves).toHaveLength(2);
});

test('a package goes into a module, and another takes the place of an item', async ({
  page,
  request,
  signInAs,
}, testInfo) => {
  const modules = new ModulesPage(page);
  const upload = new PackageUploadPage(page, 'dialog');
  const { courses } = modules;
  const token = await signInAs('author');
  await modules.open(COURSES.divided);

  await test.step('what was changed is saved before the upload', async () => {
    await courses.button('New module').click();
    await modules.name(3).fill('Safety');
    await modules.startPackage('Safety');
    await expect(upload.text(/Everything you changed here is saved first/)).toBeVisible();
    await expectSound(page);
    await upload.choose(await aZip(testInfo, 'height.zip', SCORM));
    await expect(upload.done).toBeFocused();
    await expectSound(page);
    await courses.dialogButton('Done').click();
    await expect(modules.itemMenu(LESSON)).toBeFocused();
    await modules.expectOutline([
      [D.basics, D.welcome, D.tour],
      [D.practice, D.lab],
      ['Safety', LESSON],
    ]);
  });

  await test.step('a new package keeps the name and the place of its item', async () => {
    await modules.choose(modules.itemMenu(D.lab), 'Replace the package');
    await expect(upload.text(/keeps its name and its place/)).toBeVisible();
    await upload.choose(await aZip(testInfo, 'lab.zip', CMI5));
    await expect(upload.done).toBeVisible();
    await courses.dialogButton('Done').click();
    await expect(modules.item(D.lab)).toContainText('cmi5 package');
  });
  expect((await packagesSeen(request, token)).map(({ kind }) => kind)).toEqual(['scorm', 'cmi5']);
});
