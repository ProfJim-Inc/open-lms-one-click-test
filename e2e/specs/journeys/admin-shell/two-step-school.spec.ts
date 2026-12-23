import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { AdminShellPage } from '../../../pages/admin-shell-page';

test.skip(noMockApi, 'signs in through the mock API');

const NOTICE =
  'You have admin sections waiting. You signed in through your school or company, so someone has to check your one-time code first. Ask whoever runs sign-in here. If they already have, sign out, then sign in again with a new code.';

test('a manager from a school sign-in reads who checks their code, with no button to press', async ({
  page,
  signInAs,
}) => {
  test.slow();
  const shell = new AdminShellPage(page);
  await signInAs('school-manager-without-code');
  await shell.openShell('/admin/people');
  await expect(shell.heading('Your people')).toBeVisible();
  const notice = shell.main.getByText(NOTICE);
  await expect(notice).toBeVisible();
  await expect(shell.main.getByRole('button', { name: 'Enter code' })).toHaveCount(0);
  await atEverySize(page, async () => {
    await expect(notice).toBeVisible();
  });
});
