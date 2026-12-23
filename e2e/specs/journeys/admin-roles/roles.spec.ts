import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';
import { UNITS } from '../../../mock-api/org-tree-data';

const ROLES_PATH = '/admin/roles';
const HEADING = 'Who can do what';
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`${ROLES_PATH}${query}`);
  await page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
}
const main = (page: Page): Locator => page.getByRole('main');
const region = (page: Page, name: string): Locator => main(page).getByRole('region', { name });

async function expectSound(page: Page): Promise<void> {
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await expect(main(page).getByText(RAW_API_TEXT)).toHaveCount(0);
}

async function pickPerson(page: Page, field: string, text: string, name: string): Promise<void> {
  await main(page)
    .getByRole('button', { name: new RegExp(`^${field}`) })
    .click();
  await page.getByRole('combobox', { name: 'Find a person' }).fill(text);
  await page.getByRole('option', { name: new RegExp(name) }).click();
}

test.describe('the roles screen', () => {
  test('an IT admin sees who holds each role and what each may do', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    await signInAs('it-admin');
    await open(page);

    await test.step('the page says who can do what, and how many hold each role', async () => {
      await expect(main(page).getByRole('heading', { level: 1, name: HEADING })).toBeVisible();
      if (isMobile) {
        const cards = main(page).getByRole('list', { name: HEADING });
        const creator = cards.getByRole('button', { name: /^Creator/ });
        await expectTouchTarget(creator, 'a role card');
        await creator.tap();
        await expect(creator).toHaveAttribute('aria-expanded', 'true');
        await expect(
          cards.getByRole('list', { name: 'What Creator may do' }).getByText('Add courses'),
        ).toBeVisible();
      } else {
        const table = main(page).getByRole('table', { name: HEADING });
        await expect(table.getByRole('columnheader', { name: /^IT admin 2/ })).toBeVisible();
        await expect(table.getByRole('columnheader', { name: /^Learner \d+/ })).toBeVisible();
        await expect(table.getByRole('row', { name: /^Platform settings/ })).toBeVisible();
      }
      await expectSound(page);
    });

    await test.step('the IT admins are listed, with where the role came from', async () => {
      const list = main(page).getByRole('list', { name: 'People with the IT admin role' });
      await expect(list.getByRole('listitem')).toHaveCount(2);
      await expect(list.getByText('Deactivated')).toBeVisible();
      await expect(list.getByText(/Given by the first setup/)).toBeVisible();
    });

    await test.step('another role is a tab away, and its address can be shared', async () => {
      await main(page)
        .getByRole('tab', { name: /^Creator/ })
        .click();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\?role=author$/);
      await expect(
        main(page).getByRole('list', { name: 'People with the Creator role' }),
      ).toBeVisible();
      await expectSound(page);
    });
  });

  test('an admin gives a role after saying yes, then removes it', async ({ page, signInAs }) => {
    await signInAs('admin');
    await open(page, '?role=author');

    await test.step('giving asks first', async () => {
      await pickPerson(page, 'Give the Creator role', 'mbeki', 'Grace Mbeki');
      const dialog = page.getByRole('alertdialog');
      await expect(dialog.getByText('Give Grace Mbeki the Creator role?')).toBeVisible();
      await expectNoA11yViolations(page);
      await dialog.getByRole('button', { name: 'Give role' }).click();
      await expect(
        main(page).getByRole('status').filter({ hasText: 'Grace Mbeki now has the Creator role.' }),
      ).toBeVisible();
      const list = main(page).getByRole('list', { name: 'People with the Creator role' });
      await expect(list.getByRole('link', { name: 'Grace Mbeki' })).toBeVisible();
    });

    await test.step('removing is one click, and the page says so', async () => {
      await main(page)
        .getByRole('button', { name: 'Remove the Creator role from Grace Mbeki' })
        .click();
      await expect(
        main(page)
          .getByRole('status')
          .filter({ hasText: 'Grace Mbeki no longer has the Creator role.' }),
      ).toBeVisible();
      await expectSound(page);
    });
  });

  test('an admin cannot give the IT admin role, nor change an IT admin', async ({
    page,
    signInAs,
  }) => {
    await signInAs('admin');
    await open(page);
    await expect(
      main(page).getByText(/This role allows more than your own roles do/),
    ).toBeVisible();
    await expect(main(page).getByRole('button', { name: /^Give the IT admin role/ })).toHaveCount(
      0,
    );
    await expect(
      main(page)
        .getByText(/This person can do more than you/)
        .first(),
    ).toBeVisible();
    await expect(main(page).getByRole('button', { name: /^Remove the IT admin role/ })).toHaveCount(
      0,
    );
  });

  test('an admin cannot remove their own last role that manages roles', async ({
    page,
    signInAs,
  }) => {
    await signInAs('admin');
    await open(page, '?role=admin');
    await expect(
      main(page).getByText(/This is your last role that lets you manage roles/),
    ).toBeVisible();
    await expect(
      main(page).getByRole('button', { name: /^Remove the Admin role from Priya Shah/ }),
    ).toHaveCount(0);
  });

  test('an admin manages who manages a unit', async ({ page, signInAs, isMobile }) => {
    await signInAs('admin');
    await open(page);
    const units = region(page, 'Managers over a unit');

    await test.step('choosing a unit lists its managers and where each came from', async () => {
      await units.getByRole('button', { name: /^Choose a unit/ }).click();
      await page.getByRole('combobox', { name: 'Choose a unit' }).fill('operations');
      await page.getByRole('option', { name: /^Operations$/ }).click();
      await expect(page).toHaveURL(new RegExp(`unit=${UNITS.operations}`));
      const list = units.getByRole('list', { name: 'Managers of Operations' });
      await expect(list.getByRole('listitem')).toHaveCount(2);
      await expect(list.getByText(/cannot be removed here/)).toBeVisible();
      await expectSound(page);
    });

    await test.step('making someone a manager asks first', async () => {
      await pickPerson(page, 'Make someone a manager of this unit', 'okafor', 'Daniel Okafor');
      const dialog = page.getByRole('alertdialog');
      await expect(dialog.getByText('Make Daniel Okafor a manager of Operations?')).toBeVisible();
      await dialog.getByRole('button', { name: 'Make manager' }).click();
      await expect(units.getByText('Daniel Okafor is now a manager of this unit.')).toBeVisible();
    });

    await test.step('removing a manager says so', async () => {
      const remove = units.getByRole('button', {
        name: 'Remove Grace Mbeki as a manager of Operations',
      });
      if (isMobile) {
        await expectTouchTarget(remove, 'remove a manager');
      }
      await remove.click();
      await expect(
        units.getByText('Grace Mbeki is no longer a manager of this unit.'),
      ).toBeVisible();
      await expectSound(page);
    });
  });

  test('a unit that does not exist is said plainly', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page, '?unit=33333333-3333-4333-8333-0000000000ff');
    await expect(
      region(page, 'Managers over a unit').getByText(/This unit no longer exists/),
    ).toBeVisible();
    await expectSound(page);
  });

  test('a manager is told the page is not for them', async ({ page, signInAs }) => {
    await signInAs('manager');
    await open(page);
    await expect(
      main(page).getByRole('heading', { level: 1, name: 'You do not have access to this page' }),
    ).toBeVisible();
  });
});
