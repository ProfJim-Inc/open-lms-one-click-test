import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { controlSignIn } from '../../../helpers/sign-in-api';

const SIGN_IN_PATH = '/admin/settings/sign-in';
const GROUP = '/Sales/Regional managers';
const SECRET = /scim_[\w-]{20,}/;

async function open(page: Page): Promise<void> {
  await page.goto(SIGN_IN_PATH);
  await page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
  await expect(page.getByRole('heading', { level: 1, name: 'Sign-in' })).toBeVisible();
}
const main = (page: Page): Locator => page.getByRole('main');
const mappings = (page: Page): Locator =>
  main(page).getByRole('list', { name: 'Groups that give a role' }).getByRole('listitem');
const tokens = (page: Page): Locator =>
  main(page).getByRole('list', { name: 'Sync tokens' }).getByRole('listitem');

test.describe('the sign-in settings', () => {
  test('shows what people can choose on the sign-in page', async ({ page, signInAs }) => {
    await signInAs('admin');
    await open(page);
    const ways = main(page).getByRole('list', { name: 'Ways to sign in' }).getByRole('listitem');
    await expect(ways).toHaveCount(3);
    await expect(ways.nth(0)).toContainText('Email and password');
    await expect(ways.nth(1)).toContainText('Sign in with Google');
    await expect(ways.nth(2)).toContainText('Sign in with Müller & Söhne');
    await expect(ways.nth(2)).toContainText('Short name: work-sso');
    await expectNoA11yViolations(page);
  });

  test('a group is given a role, then another, then none', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page);
    const row = mappings(page).filter({ hasText: GROUP });

    await test.step('add', async () => {
      await main(page).getByRole('button', { name: 'Add a mapping' }).click();
      const dialog = page.getByRole('dialog', { name: 'Add a mapping' });
      await dialog.getByRole('textbox', { name: 'Group path' }).fill(GROUP);
      await dialog.getByRole('combobox', { name: 'Role' }).click();
      await page.getByRole('option', { name: /^Creator/ }).click();
      await expectNoA11yViolations(page);
      await dialog.getByRole('button', { name: 'Add mapping' }).click();
      await expect(row).toContainText('Creator');
    });

    await test.step('change the role', async () => {
      await row.getByRole('button', { name: /^Change role/ }).click();
      await page.getByRole('dialog').getByRole('combobox', { name: 'Role' }).click();
      await page.getByRole('option', { name: /^Admin/ }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Save role' }).click();
      await expect(row).toContainText('Admin');
    });

    await test.step('remove, after being asked', async () => {
      await row.getByRole('button', { name: /^Remove/ }).click();
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: /^Remove/ })
        .click();
      await expect(row).toHaveCount(0);
    });
  });

  test('a token is shown once, then only named, then revoked', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page);
    await main(page).getByRole('button', { name: 'Create token' }).click();
    await page.getByRole('dialog').getByRole('textbox', { name: 'Name' }).fill('Okta');
    await page.getByRole('dialog').getByRole('button', { name: 'Create token' }).click();

    const shown = page.getByRole('dialog', { name: 'Copy your token now' });
    await expect(shown.getByText(SECRET)).toBeVisible();
    await expect(shown.getByRole('alert')).toContainText('You will not see it again');
    await expectNoA11yViolations(page);
    await shown.getByRole('button', { name: 'Done' }).click();

    const row = tokens(page).filter({ hasText: 'Okta' });
    await expect(row).toContainText('Active');
    await expect(page.getByText(SECRET)).toHaveCount(0);
    expect(page.url()).not.toMatch(/scim_/);

    await row.getByRole('button', { name: /^Revoke/ }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /^Revoke/ })
      .click();
    await expect(row).toContainText('Revoked');
    await expect(row.getByRole('button')).toHaveCount(0);
  });

  test('an admin manages the groups, and sees no sync tokens', async ({ page, signInAs }) => {
    await signInAs('admin');
    await open(page);
    await expect(mappings(page)).toHaveCount(4);
    await main(page).getByRole('button', { name: 'Add a mapping' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a mapping' });
    await dialog.getByRole('combobox', { name: 'Role' }).click();
    await expect(page.getByRole('option', { name: /^Creator/ })).toBeVisible();
    await expect(page.getByRole('option', { name: /^IT admin/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    const itAdmins = mappings(page).filter({ hasText: '/IT-Platform' });
    await expect(itAdmins).toContainText('Only an IT admin can change this');
    await expect(itAdmins.getByRole('button')).toHaveCount(0);
    await expect(main(page).getByText('Account sync (SCIM)')).toHaveCount(0);
    await expect(main(page).getByRole('button', { name: 'Create token' })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('says so when nothing is set up yet', async ({ page, signInAs, request }) => {
    await controlSignIn(request, await signInAs('it-admin'), { op: 'clear' });
    await open(page);
    await expect(main(page).getByText('No groups are mapped yet')).toBeVisible();
    await expect(main(page).getByText('No tokens yet')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('keeps every row and its actions on screen at every size', async ({ page, signInAs }) => {
    test.slow();
    await signInAs('it-admin');
    await open(page);
    const create = main(page).getByRole('button', { name: 'Create token' });
    await atEverySize(page, async () => {
      await expect(mappings(page)).toHaveCount(4);
      await expect(tokens(page)).toHaveCount(2);
      await create.scrollIntoViewIfNeeded();
      await expect(create).toBeInViewport({ ratio: 0.98 });
    });
  });
});
