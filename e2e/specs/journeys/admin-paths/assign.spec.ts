import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { failPaths } from '../../../helpers/paths-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { PATHS } from '../../../mock-api/learning-paths-data';
import { PathsPage } from '../../../pages/paths-page';

const OPEN = { name: 'Assign', exact: true } as const;
const EVERY_SIZE = 180_000;
const NEXT_YEAR = new Date().getUTCFullYear() + 1;

test.skip(noMockApi, 'signs in through the mock API');

test('an admin gives a path to a person, a group, a team and everyone', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const paths = new PathsPage(page);
  const { courses } = paths;
  const { dialog, assigned } = courses;
  const pick = (name: string) => dialog.getByRole('radio', { name, exact: true }).check();
  await signInAs('admin');
  await paths.openPath(PATHS.leading);

  await test.step('nobody chosen is said before anything is saved', async () => {
    await assigned.getByRole('button', OPEN).click();
    await expectSound(page);
    await courses.dialogButton('Assign').click();
    await expect(dialog.getByText('Choose who gets the path.')).toBeVisible();
  });

  await test.step('a group, due a number of days after each person gets it', async () => {
    await courses.chooseAudience('Book club');
    await pick('A number of days after each person gets it');
    await courses.dialogField('Days').fill('0');
    await courses.dialogButton('Assign').click();
    await expect(dialog.getByText(/^Use a whole number from 1 to/)).toBeVisible();
    await expectSound(page);
    await courses.dialogField('Days').fill('30');
    await courses.dialogButton('Assign').click();
    await expect(assigned.getByText('Book club now has this path.')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(paths.given('Book club')).toContainText(
      'Group • Due 30 days after each person gets it',
    );
    await expect(paths.learners.getByText('Farid Haddad')).toBeVisible();
  });

  await test.step('a team without the teams below it, due on a date', async () => {
    await assigned.getByRole('button', OPEN).click();
    await courses.chooseAudience('Sales');
    await dialog.getByRole('checkbox', { name: 'Include the teams below it' }).uncheck();
    await pick('On a date');
    await dialog.getByLabel('Date', { exact: true }).fill('2020-01-31');
    await courses.dialogButton('Assign').click();
    await expect(dialog.getByText('Choose a date from today on.')).toBeVisible();
    await dialog.getByLabel('Date', { exact: true }).fill(`${NEXT_YEAR}-01-31`);
    await courses.dialogButton('Assign').click();
    await expect(paths.given('Sales')).toContainText(
      `Team, without the teams below it • Due 31 Jan ${NEXT_YEAR}`,
    );
  });

  await test.step('a person with no due date, and everyone', async () => {
    await assigned.getByRole('button', OPEN).click();
    await pick('One person');
    await dialog.getByRole('button', { name: /^Person/ }).click();
    await page.getByRole('combobox', { name: 'Find a person' }).fill('mbeki');
    await page.getByRole('option', { name: /Grace Mbeki/ }).click();
    await courses.dialogButton('Assign').click();
    await expect(paths.given('Grace Mbeki')).toContainText('Person • No due date');
    await assigned.getByRole('button', OPEN).click();
    await pick('Everyone in the organisation');
    await courses.dialogButton('Assign').click();
    await expect(paths.given('Everyone')).toBeVisible();
    await expectSound(page);
  });

  await test.step('a due date is changed, and the path taken away after a question', async () => {
    if (isMobile) {
      await expectTouchTarget(paths.menu('Book club'), 'the menu of a group');
    }
    await paths.choose('Book club', 'Change due date');
    await expect(courses.dialogField('Days')).toHaveValue('30');
    await expectSound(page);
    await pick('No due date');
    await courses.dialogButton('Save due date').click();
    await expect(assigned.getByText('The due date for Book club is changed.')).toBeVisible();
    await expect(paths.given('Book club')).toContainText('Group • No due date');
    await paths.choose('Book club', 'Remove');
    await expectSound(page);
    await courses.confirm('Remove').click();
    await expect(assigned.getByText('Book club no longer has this path.')).toBeVisible();
    await expect(paths.given('Book club')).toHaveCount(0);
  });
});

test('a refusal is said in the popup, which stays open', async ({ page, signInAs, request }) => {
  const paths = new PathsPage(page);
  const { courses } = paths;
  const token = await signInAs('admin');
  await paths.openPath(PATHS.sales);
  await courses.assigned.getByRole('button', OPEN).click();
  await courses.chooseAudience('Book club');
  await courses.dialogButton('Assign').click();
  await expect(courses.dialog.getByText(/already with another due date/)).toBeVisible();
  await failPaths(request, token, 'forbidden');
  await courses.dialogButton('Assign').click();
  await expect(courses.dialog.getByText(/You can no longer do this/)).toBeVisible();
  await expectSound(page);
});

test('assigning fits every size', async ({ page, signInAs, isMobile }) => {
  test.skip(isMobile, 'sets its own sizes');
  test.setTimeout(EVERY_SIZE);
  const paths = new PathsPage(page);
  const { courses } = paths;
  await signInAs('admin');
  await paths.openPath(PATHS.sales);
  await courses.assigned.getByRole('button', OPEN).click();
  await courses.chooseAudience('Sales');
  await courses.dialog.getByRole('radio', { name: 'On a date' }).check();
  await atEverySize(page, () => expect(courses.dialogButton('Assign')).toBeInViewport());
});
