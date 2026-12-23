import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { AdminShellPage } from '../../../pages/admin-shell-page';

const PATH = '/admin/settings/outside-tools';
const NAME = 'Roleplay studio';

const open = (page: Page) => new AdminShellPage(page).openShell(PATH);
const tool = (page: Page, name: string): Locator =>
  page.getByRole('list', { name: 'Outside tools' }).getByRole('listitem').filter({ hasText: name });

async function choose(page: Page, name: string, item: string): Promise<Locator> {
  await page.getByRole('button', { name: `Actions for ${name}` }).click();
  await page.getByRole('menuitem', { name: item }).click();
  return page.getByRole(item === 'Remove' ? 'alertdialog' : 'dialog');
}

test.describe('the outside tools settings', () => {
  test('a tool is added, tested, changed and removed', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page);

    await test.step('add, which gives our addresses', async () => {
      await page.getByRole('button', { name: 'Add tool' }).click();
      const dialog = page.getByRole('dialog');
      const field = (name: string) => dialog.getByRole('textbox', { name, exact: true });
      await field('Name').fill(NAME);
      await field('Login address').fill('http://studio.example.org/login');
      await field('Launch address').fill('https://studio.example.org/launch');
      await field('Key address').fill('https://studio.example.org/jwks');
      await expect(dialog.getByRole('checkbox', { checked: true })).toHaveCount(0);
      await expectNoA11yViolations(page);
      await dialog.getByRole('button', { name: 'Add tool' }).click();
      await expect(
        dialog.getByText('Enter the full address, starting with https://'),
      ).toBeVisible();
      await field('Login address').fill('https://studio.example.org/login');
      await dialog.getByRole('button', { name: 'Add tool' }).click();
      // The first address, though the form was scrolled to its end.
      await expect(dialog.getByText('Issuer, or platform ID')).toBeInViewport();
      await expect(dialog).toContainText('https://learn.example.org/lti/auth');
      await expectNoA11yViolations(page);
      await dialog.getByRole('button', { name: 'Done' }).click();
      await expect(tool(page, NAME)).toContainText('Is not told who the learner is');
    });

    await test.step('test', async () => {
      const dialog = await choose(page, NAME, 'Test connection');
      await dialog.getByRole('button', { name: 'Test now' }).click();
      await expect(dialog.getByText('The key address gives a key we can use.')).toBeVisible();
      await expectNoA11yViolations(page);
      await dialog.getByRole('button', { name: 'Done' }).click();
    });

    await test.step('let it know the name', async () => {
      const dialog = await choose(page, NAME, 'Edit');
      await dialog.getByRole('checkbox', { name: 'Name' }).check();
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect(tool(page, NAME)).toContainText("Gets the learner's name");
    });

    await test.step('remove', async () => {
      const dialog = await choose(page, NAME, 'Remove');
      await dialog.getByRole('button', { name: 'Remove tool' }).click();
      await expect(tool(page, NAME)).toHaveCount(0);
    });
  });

  test('a tool that a course opens stays', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page);
    const dialog = await choose(page, 'Practice coach', 'Remove');
    await dialog.getByRole('button', { name: 'Remove tool' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('a course opens it');
    await expect(tool(page, 'Practice coach')).toHaveCount(1);
  });

  test('an admin who does not set up the platform has no such page', async ({ page, signInAs }) => {
    await signInAs('admin');
    const shell = new AdminShellPage(page);
    await shell.open(PATH);
    await expect(shell.heading('You do not have access to this page')).toBeVisible();
  });

  test('fits every screen', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page);
    await atEverySize(page, async () => {
      await expect(tool(page, 'Practice coach')).toBeVisible();
    });
  });
});
