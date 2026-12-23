import { expect, test } from '../../../fixtures/learner';
import { noMockApi } from '../../../helpers/mock-api';
import { controlPeople, peopleRequests } from '../../../helpers/people-api';
import { expectSound } from '../../../helpers/sound';
import { PeopleImportPage } from '../../../pages/people-import-page';

const answered = (status: number): RegExp[] => [
  new RegExp(String.raw`HTTP ${status}: .*/admin-api/people/import`),
  new RegExp(`status of ${status}`),
];

test.skip(noMockApi, 'signs in through the mock API');

test('files that cannot be read say why, and nobody is added', async ({
  pageExpecting,
  signInAs,
  request,
}) => {
  const page = await pageExpecting(answered(400));
  const file = new PeopleImportPage(page);
  const token = await signInAs('admin');
  await file.open();

  await test.step('empty', async () => {
    await file.choose('', 'empty.csv');
    await expect(file.heading('empty.csv was not imported')).toBeFocused();
    await expect(file.main.getByText(/It has no people in it/)).toBeVisible();
    await expectSound(page);
  });
  await test.step('no column named email, or a separator nobody uses', async () => {
    await file.choose('name|email\nNoor|noor@example.org');
    await expect(file.main.getByText(/one of them has to be email/)).toBeVisible();
  });
  await test.step('not a CSV', async () => {
    await file.choose('x', 'people.xlsx');
    await expect(file.main.getByText(/This is not a CSV file/)).toBeVisible();
  });
  await test.step('over 5 MB', async () => {
    await file.choose('x'.repeat(5 * 1024 * 1024 + 1));
    await expect(file.main.getByText(/This file is over 5 MB/)).toBeVisible();
    await expectSound(page);
  });
  await test.step('semicolons, as Excel writes them in many countries, just work', async () => {
    await file.choose('name;email\nNoor Halim;noor.halim@example.org');
    await expect(file.counts.first()).toHaveText('1 new');
  });
  const asked = await peopleRequests(request, token);
  expect(asked.filter((line) => line.startsWith('POST /people/import?'))).toEqual([]);
});

test('an import that is saved but never answered is found out by the page, and made once', async ({
  pageExpecting,
  signInAs,
  request,
}) => {
  const page = await pageExpecting(answered(504));
  const file = new PeopleImportPage(page);
  const token = await signInAs('admin');
  await controlPeople(request, token, { op: 'importUnanswered' });
  await file.open();
  await file.choose('email\nnoor.halim@example.org\ngrace.mbeki@example.org');
  await file.button('Import 1 person').click();
  await expect(file.heading('Finding out what was saved')).toBeFocused();
  await expect(file.main.getByText(/nobody is added twice/)).toBeVisible();
  await expect(file.main.getByText(/was not imported/)).toHaveCount(0);
  await expectSound(page);
  await file.main.getByRole('link', { name: 'People', exact: true }).click();
  await expect(file.leaveUnsureQuestion).toBeVisible();
  await file.leaveUnsureQuestion.getByRole('button', { name: 'Stay here' }).click();
  await expect(file.leaveUnsureQuestion).toHaveCount(0);

  await expect(file.heading('1 person is here now')).toBeFocused({ timeout: 20_000 });
  await expect(file.main.getByText(/Everyone it could add is here/)).toBeVisible();
  await expectSound(page);
  const asked = await peopleRequests(request, token);
  expect(asked.filter((line) => line.startsWith('POST /people/import?'))).toHaveLength(1);
});
