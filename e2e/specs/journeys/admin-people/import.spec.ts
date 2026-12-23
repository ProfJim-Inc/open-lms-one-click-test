import { readFile } from 'node:fs/promises';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { controlPeople, peopleRequests } from '../../../helpers/people-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { FIXTURES } from '../../../mock-api/people-data';
import { PeopleImportPage } from '../../../pages/people-import-page';
import { PeoplePage } from '../../../pages/people-page';

const REFUSED = "Lines that can't be used";
const NEEDS_ACCOUNT = /No emails are sent. New people also need a sign-in account/;

const FILE = [
  'name,email,team,role,phone',
  'Noor Halim,noor.halim@example.org,Sales,Learner,1',
  '"Reyes, Tomas",tomas.reyes@example.org,,Manager,2',
  'Grace Mbeki,GRACE.MBEKI@example.org,,,3',
  'No Email,,,,4',
  'Wrong Address,wrong at example,,,5',
  'Twice,noor.halim@example.org,,,6',
  'Lost Team,lost.team@example.org,Marketing,,7',
  'Odd Role,odd.role@example.org,,Emperor,8',
  'Too High,too.high@example.org,,IT admin,9',
].join('\r\n');

const imports = (log: string[]): string[] =>
  log.filter((line) => line.startsWith('POST /people/import?'));

test.describe('importing people from a CSV file', () => {
  test('an admin sees what a file will do, imports it, and finds the people in the list', async ({
    page,
    signInAs,
    request,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    const file = new PeopleImportPage(page);
    const token = await signInAs('admin');

    await test.step('Import CSV is next to Invite people', async () => {
      await people.openList();
      await people.button('Import CSV').click();
      await expect(file.heading('Import people')).toBeVisible();
      await expect(page).toHaveTitle('Import people · Open LMS admin');
      await expectSound(page);
      if (isMobile) {
        await expectTouchTarget(file.button('Choose a file'), 'choose a file');
        await expectTouchTarget(file.button('Download an example file'), 'example file');
      }
    });

    await test.step('the example file imports as it is', async () => {
      const saved = page.waitForEvent('download');
      await file.button('Download an example file').click();
      const text = await readFile(await (await saved).path(), 'utf8');
      await file.choose(text, 'people-example.csv');
      await expect(file.counts).toHaveText(['3 new', '0 already here', "0 can't be used"]);
      await expect(file.button('Import 3 people')).toBeVisible();
      await file.button('Choose another file').click();
    });

    await test.step('the check counts everyone and gives each line it cannot use', async () => {
      await file.choose(FILE);
      await expect(file.heading('people.csv')).toBeFocused();
      await expect(file.counts).toHaveText(['2 new', '1 already here', "6 can't be used"]);
      await expect(file.lines(REFUSED)).toHaveText([
        /Line 5.*No Email.*It has no email/,
        /Line 6.*wrong at example.*not a valid address/,
        /Line 7.*earlier line/,
        /Line 8.*no team with this name.*Marketing/,
        /Line 9.*no role with this name.*Emperor/,
        /Line 10.*cannot give this role/,
      ]);
      await expect(file.main.getByText('This column is not used: phone.')).toBeVisible();
      await expect(file.main.getByText(NEEDS_ACCOUNT)).toBeVisible();
      await expectSound(page);
      expect(imports(await peopleRequests(request, token))).toEqual([]);
    });

    await test.step('the lines left out can be saved with their reasons', async () => {
      const saved = page.waitForEvent('download');
      await file.button('Download these lines').click();
      const text = await readFile(await (await saved).path(), 'utf8');
      expect(text).toContain('line,reason,name,email,team,role');
      expect(text).toContain('Wrong Address,wrong at example');
      expect(text.trim().split('\r\n')).toHaveLength(7);
    });

    await test.step('a double click imports once', async () => {
      await file.button('Import 2 people, leave out 6 lines').dblclick();
      await expect(file.heading('2 people added')).toBeFocused();
      await expect(
        file.main.getByText('1 person was already here. 6 lines were left out.'),
      ).toBeVisible();
      await expect(
        file.main.getByText(/No emails were sent. Invite them from People/),
      ).toBeVisible();
      await expect(file.button('Download the 6 lines left out')).toBeVisible();
      await expectSound(page);
      expect(imports(await peopleRequests(request, token))).toHaveLength(1);
    });

    await test.step('they are in the list, with no invite', async () => {
      await file.button('See people').click();
      await people.search.fill('reyes, tomas');
      await expect(people.people).toHaveCount(1);
      await expect(people.results).toContainText('Added');
      await expect(people.results).toContainText('No invite');
      await expect(people.results).toContainText('Manager');
    });
  });

  test('leaving while it runs asks first, and staying shows the result', async ({
    page,
    signInAs,
    request,
  }) => {
    const file = new PeopleImportPage(page);
    const token = await signInAs('admin');
    await controlPeople(request, token, { op: 'holdImport', held: true });
    await file.open();
    await file.choose('email\nnoor.halim@example.org');
    await file.button('Import 1 person').click();
    await expect(file.heading('Importing 1 person')).toBeFocused();
    await expect(file.main.getByText(/do not start it again/)).toBeVisible();
    await expect(file.main.getByText(/^Working for \d+ seconds?\.$/)).toBeVisible();
    await expectSound(page);

    await file.main.getByRole('link', { name: 'People', exact: true }).click();
    await expect(file.leaveQuestion).toBeVisible();
    await expectNoA11yViolations(page);
    await file.leaveQuestion.getByRole('button', { name: 'Stay here' }).click();
    await expect(file.leaveQuestion).toHaveCount(0);

    await controlPeople(request, token, { op: 'holdImport', held: false });
    await expect(file.heading('1 person added')).toBeVisible();
  });

  test('numbers that changed since the check are explained', async ({
    page,
    signInAs,
    request,
  }) => {
    const file = new PeopleImportPage(page);
    const token = await signInAs('admin');
    await file.open();
    await file.choose('email\nnoor.halim@example.org\ngrace.mbeki@example.org');
    await expect(file.counts).toHaveText(['1 new', '1 already here', "0 can't be used"]);
    await controlPeople(request, token, { op: 'remove', id: FIXTURES.plain });
    await file.button('Import 1 person').click();
    await expect(file.heading('2 people added')).toBeVisible();
    await expect(file.main.getByText(/These numbers differ from the check/)).toBeVisible();
  });

  test('every step fits every size', async ({ page, signInAs }) => {
    test.slow();
    const file = new PeopleImportPage(page);
    await signInAs('admin');
    await file.open();
    await atEverySize(page, async () => expect(file.button('Choose a file')).toBeVisible());
    const long = `${'Wolfeschlegelsteinhausenbergerdorff'.repeat(3)},${'a'.repeat(60)} at example`;
    await file.choose(`${FILE}\r\n${long}`, `${'people-of-the-whole-company-'.repeat(4)}.csv`);
    await atEverySize(page, async () =>
      expect(file.button('Import 2 people, leave out 7 lines')).toBeVisible(),
    );
    await file.button(/^Import 2 people/).click();
    await atEverySize(page, async () => expect(file.heading('2 people added')).toBeVisible());
  });

  test('a manager is not offered it, and the address is refused', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    const file = new PeopleImportPage(page);
    await signInAs('manager');
    await people.openList();
    await expect(people.button('Import CSV')).toHaveCount(0);
    await file.open();
    await expect(people.heading('You do not have access to this page')).toBeVisible();
    await expect(file.main.locator('input[type="file"]')).toHaveCount(0);
  });
});
