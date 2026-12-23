import { readFile } from 'node:fs/promises';
import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { controlPeople } from '../../../helpers/people-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { PeopleImportPage } from '../../../pages/people-import-page';

const FILE = [
  'name,email,role',
  'Noor Halim,noor.halim@example.org,Admin',
  'Tomas Reyes,tomas.reyes@example.org,Auditor',
  'Eva Lind,eva.lind@example.org,Admin',
  'Sam Osei,sam.osei@example.org,Learner',
].join('\r\n');

test.skip(noMockApi, 'signs in through the mock API');

test('an import names those whose admin role needs one more step, and says what is left', async ({
  page,
  signInAs,
  request,
  isMobile,
}) => {
  const file = new PeopleImportPage(page);
  const token = await signInAs('admin');
  const states = ['check_device', 'unconfirmed', 'no_account'] as const;
  await controlPeople(request, token, { op: 'importCodes', states: [...states] });
  await file.open();
  await file.choose(FILE);
  await file.button('Import 4 people').click();
  await expect(file.heading('4 people added')).toBeFocused();

  await test.step('each step is an alert, with the names under it', async () => {
    await expect(file.alerts).toHaveText([
      /someone must check their device first.*assigns lms-admin to them in Keycloak/,
      /did not confirm that it asks this person for a one-time code/,
    ]);
    await expect(file.stepsLeft).toHaveText([
      'Noor Halim, noor.halim@example.org',
      'Tomas Reyes, tomas.reyes@example.org',
    ]);
    await expect(file.main.getByText(/^1 new admin or auditor has no sign-in/)).toBeVisible();
    await expectSound(page);
    if (isMobile) {
      await expectTouchTarget(file.button('Download these names'), 'download the names');
    }
  });

  await test.step('the names can be handed on, with what is left', async () => {
    const saved = page.waitForEvent('download');
    await file.button('Download these names').click();
    const text = await readFile(await (await saved).path(), 'utf8');
    expect(text.trim().split('\r\n')).toHaveLength(3);
    expect(text).toMatch(/Noor Halim,noor\.halim@example\.org,"One more step is left/);
  });

  await atEverySize(page, async () => expect(file.button('See people')).toBeVisible());
});

test('many names stay short until asked for, and those not named are counted', async ({
  page,
  signInAs,
  request,
  isMobile,
}) => {
  const file = new PeopleImportPage(page);
  const token = await signInAs('admin');
  await controlPeople(request, token, { op: 'importCodes', states: ['check_device'] });
  await file.open();
  const many = Array.from({ length: 60 }, (_, at) => `person${at + 1}@example.org,Admin`);
  await file.choose(['email,role', ...many].join('\n'));
  await file.button('Import 60 people').click();

  await expect(file.stepsLeft.first().getByRole('listitem')).toHaveCount(10);
  await expect(file.main.getByText(/^10 more people have a step left/)).toBeVisible();
  const rest = file.main.getByText('Show 40 more');
  if (isMobile) {
    await expectTouchTarget(rest, 'show the rest');
  }
  await rest.click();
  await expect(file.stepsLeft.last().getByRole('listitem')).toHaveCount(40);
  await expectSound(page);
});
