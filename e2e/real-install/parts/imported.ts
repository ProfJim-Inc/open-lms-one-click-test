import { expect, type Page } from '@playwright/test';
import { PeopleImportPage } from '../../pages/people-import-page';
import { PeoplePage } from '../../pages/people-page';
import { LEARNER, nameOf, type Someone } from './people';
import { bothSizes } from './pictures';
import { addToList } from './roles';

export const IMPORTED: Someone = {
  first: 'Nia',
  last: 'Mensah',
  email: 'nia.mensah@example.test',
};

/** Someone new, someone who is here already, and a line that cannot be used. */
const FILE = [
  'name,email',
  `${nameOf(IMPORTED)},${IMPORTED.email}`,
  `${nameOf(LEARNER)},${LEARNER.email.toUpperCase()}`,
  'Wrong Address,wrong at example',
].join('\r\n');

export async function importPeople(page: Page): Promise<void> {
  const people = new PeoplePage(page);
  const file = new PeopleImportPage(page);
  await people.openList();
  await people.button('Import CSV').click();
  await expect(file.heading('Import people')).toBeVisible();
  await file.choose(FILE);
  await expect(file.counts).toHaveText(['1 new', '1 already here', "1 can't be used"]);
  await expect(file.lines("Lines that can't be used")).toHaveText([
    /Line 4.*wrong at example.*not a valid address/,
  ]);
  await bothSizes(page, 'import-checked');
  await file.button('Import 1 person, leave out 1 line').click();
  await expect(file.heading('1 person added')).toBeVisible();
  await expect(
    file.main.getByText('1 person was already here. 1 line was left out.'),
  ).toBeVisible();
  await bothSizes(page, 'import-done');
  await file.button('See people').click();
  await expect(people.person(nameOf(IMPORTED))).toBeVisible();
}

/** Adds them by hand when the import did not, so a broken import hides nothing after it. */
export async function haveImported(page: Page): Promise<void> {
  const people = new PeoplePage(page);
  await people.openList();
  await expect(people.person(nameOf(LEARNER))).toBeVisible();
  if ((await people.person(nameOf(IMPORTED)).count()) === 0) {
    await addToList(page, IMPORTED);
  }
}
