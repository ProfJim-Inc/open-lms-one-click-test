import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { AdminShellPage } from '../../../pages/admin-shell-page';

const PATH = '/admin/settings/connectors';

test.describe('the connectors learners may use', () => {
  test.skip(noMockApi, 'signs in through the mock API');

  test('an admin adds one from the list and removes another', async ({ page, signInAs }) => {
    const shell = new AdminShellPage(page);
    const button = (name: string) => shell.main.getByRole('button', { name, exact: true });
    const actions = (name: string) => button(`Actions for ${name}`);
    await signInAs('admin');
    await shell.openShell(PATH);
    await expect(shell.heading('1 of 10 added, all read-only')).toBeVisible();
    await expect(actions('Salesforce')).toBeVisible();
    await expect(actions('Google Drive')).toBeHidden();
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);

    await test.step('adds Google Drive with the company app', async () => {
      await button('Add a source').click();
      const list = page.getByRole('dialog', { name: 'Add a source' });
      await expect(list.getByRole('listitem')).toHaveCount(9);
      await expectNoA11yViolations(page);
      await list.getByRole('button', { name: /Google Drive/ }).click();
      const dialog = page.getByRole('dialog', { name: 'Add Google Drive' });
      await expect(dialog.getByLabel('Return address')).toHaveValue(/\/connections\/return$/);
      await dialog.getByLabel('Client ID').fill('example-client');
      await dialog.getByLabel('Client secret').fill('example-word');
      await expectNoA11yViolations(page);
      await dialog.getByRole('button', { name: 'Add', exact: true }).click();
      await expect(
        shell.main.getByText('Google Drive is added. Learners can connect it.'),
      ).toBeVisible();
      await expect(actions('Google Drive')).toBeVisible();
      await expect(button('Add a source')).toBeFocused();
      await expect(shell.heading('2 of 10 added, all read-only')).toBeVisible();
    });

    await test.step('removes Salesforce after reading who loses it', async () => {
      await actions('Salesforce').click();
      await page.getByRole('menuitem', { name: 'Remove' }).click();
      const question = page.getByRole('alertdialog');
      await expect(question).toContainText('3 people will be disconnected');
      await expectNoA11yViolations(page);
      await question.getByRole('button', { name: 'Remove', exact: true }).click();
      await expect(shell.main.getByText('Salesforce is removed.')).toBeVisible();
      await expect(button('Add a source')).toBeFocused();
      await page.waitForLoadState('networkidle');
      await page.reload();
      await expect(actions('Google Drive')).toBeVisible();
      await expect(actions('Salesforce')).toBeHidden();
    });
  });
});
