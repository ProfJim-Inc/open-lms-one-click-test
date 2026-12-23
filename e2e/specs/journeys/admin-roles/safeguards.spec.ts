import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { controlOrgTree } from '../../../helpers/org-tree-api';
import { controlPeople } from '../../../helpers/people-api';
import type { PeopleControl } from '../../../mock-api/people';
import { UNITS } from '../../../mock-api/org-tree-data';
import { FIXTURES } from '../../../mock-api/people-data';
import { PEOPLE } from '../../../mock-api/personas';

const ROLES_PATH = '/admin/roles';
const OPERATIONS = `?unit=${UNITS.operations}`;
const DEACTIVATED = 'This person is deactivated, so they cannot be given this role.';
const ALREADY_HELD = 'This person already has this role.';
const ABOVE_YOU = 'This person can do more than you, so you cannot change their roles.';
const GIVE_MANAGER = 'Make someone a manager of this unit';
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`${ROLES_PATH}${query}`);
  await page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
}
const main = (page: Page): Locator => page.getByRole('main');
const units = (page: Page): Locator =>
  main(page).getByRole('region', { name: 'Managers over a unit' });

async function pickPerson(page: Page, field: string, text: string, name: string): Promise<void> {
  await main(page)
    .getByRole('button', { name: new RegExp(`^${field}`) })
    .click();
  await page.getByRole('combobox', { name: 'Find a person' }).fill(text);
  await page.getByRole('option', { name: new RegExp(name) }).click();
}

/** The reason is on the page, nothing asks to confirm, and the page is still sound. */
async function expectRefusedUpFront(page: Page, reason: string): Promise<void> {
  await expect(main(page).getByRole('alert').filter({ hasText: reason })).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await expect(main(page).getByText(RAW_API_TEXT)).toHaveCount(0);
}

test.describe('a role across the organisation and a deactivated person', () => {
  test('the picker does not offer the role, and says why', async ({ page, signInAs }) => {
    await signInAs('admin');
    await open(page, '?role=author');
    await pickPerson(page, 'Give the Creator role', 'lena tanaka', 'Lena Tanaka');
    await expectRefusedUpFront(page, DEACTIVATED);
  });

  test('a person deactivated while the question is open is not given it', async ({
    page,
    request,
    signInAs,
  }) => {
    const token = await signInAs('admin');
    await open(page, '?role=author');
    await pickPerson(page, 'Give the Creator role', 'mbeki', 'Grace Mbeki');
    const dialog = page.getByRole('alertdialog');
    await expect(dialog.getByText('Give Grace Mbeki the Creator role?')).toBeVisible();
    await controlPeople(request, token, {
      op: 'edit',
      id: FIXTURES.plain,
      patch: { status: 'deactivated' },
    });
    await dialog.getByRole('button', { name: 'Give role' }).click();
    await expect(main(page).getByRole('alert').filter({ hasText: DEACTIVATED })).toBeVisible();
    const holders = main(page).getByRole('list', { name: 'People with the Creator role' });
    await expect(holders.getByRole('link', { name: 'Grace Mbeki' })).toHaveCount(0);
    await expect(main(page).getByText(RAW_API_TEXT)).toHaveCount(0);
  });

  test('a role they hold is still taken away', async ({ page, signInAs }) => {
    await signInAs('admin');
    await open(page, '?role=manager');
    const holders = main(page).getByRole('list', { name: 'People with the Manager role' });
    await expect(holders.getByRole('listitem').filter({ hasText: 'Ivo Sato' })).toContainText(
      'Deactivated',
    );
    await main(page).getByRole('button', { name: 'Remove the Manager role from Ivo Sato' }).click();
    await expect(
      main(page)
        .getByRole('status')
        .filter({ hasText: 'Ivo Sato no longer has the Manager role.' }),
    ).toBeVisible();
    await expect(holders.getByRole('link', { name: 'Ivo Sato' })).toHaveCount(0);
  });
});

test.describe('who is made a manager of a unit', () => {
  test('someone who manages it already is not made a manager again', async ({ page, signInAs }) => {
    await signInAs('admin');
    await open(page, OPERATIONS);
    await pickPerson(page, GIVE_MANAGER, 'mbeki', 'Grace Mbeki');
    await expectRefusedUpFront(page, ALREADY_HELD);
  });

  test('an admin is not offered an IT admin', async ({ page, signInAs }) => {
    await signInAs('admin');
    await open(page, OPERATIONS);
    await pickPerson(page, GIVE_MANAGER, 'asha', 'Asha Rao');
    await expectRefusedUpFront(page, ABOVE_YOU);
  });

  test('an IT admin still makes an IT admin a manager', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page, OPERATIONS);
    await pickPerson(page, GIVE_MANAGER, 'asha', 'Asha Rao');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Make manager' }).click();
    await expect(units(page).getByText('Asha Rao is now a manager of this unit.')).toBeVisible();
  });

  // What became of the person while the question was open, and what the page says of it.
  type Patch = Extract<PeopleControl, { op: 'edit' }>['patch'];
  const MEANWHILE: readonly [string, Patch, string][] = [
    ['deactivated', { status: 'deactivated' }, DEACTIVATED],
    ['made an IT admin', { roles: [{ role: 'it_admin', sources: ['manual'] }] }, ABOVE_YOU],
  ];

  for (const [what, patch, reason] of MEANWHILE) {
    test(`a person ${what} while the question is open is not made a manager`, async ({
      page,
      request,
      signInAs,
    }) => {
      const token = await signInAs('admin');
      await open(page, OPERATIONS);
      await pickPerson(page, GIVE_MANAGER, 'okafor', 'Daniel Okafor');
      const dialog = page.getByRole('alertdialog');
      await expect(dialog.getByText('Make Daniel Okafor a manager of Operations?')).toBeVisible();
      await controlPeople(request, token, { op: 'edit', id: PEOPLE.manager.id, patch });
      await dialog.getByRole('button', { name: 'Make manager' }).click();
      await expect(units(page).getByRole('alert').filter({ hasText: reason })).toBeVisible();
      const managers = units(page).getByRole('list', { name: 'Managers of Operations' });
      await expect(managers.getByRole('link', { name: 'Daniel Okafor' })).toHaveCount(0);
      await expect(main(page).getByText(RAW_API_TEXT)).toHaveCount(0);
    });
  }

  test('an admin who removes an IT admin as a manager is refused, with the reason', async ({
    page,
    request,
    signInAs,
  }) => {
    const token = await signInAs('admin');
    await controlOrgTree(request, token, {
      op: 'manage',
      unitId: UNITS.operations,
      personId: PEOPLE['it-admin'].id,
    });
    await open(page, OPERATIONS);
    const managers = units(page).getByRole('list', { name: 'Managers of Operations' });
    await units(page)
      .getByRole('button', { name: 'Remove Asha Rao as a manager of Operations' })
      .click();
    await expect(units(page).getByRole('alert').filter({ hasText: ABOVE_YOU })).toBeVisible();
    await expect(managers.getByRole('link', { name: 'Asha Rao' })).toBeVisible();
    await expect(main(page).getByText(RAW_API_TEXT)).toHaveCount(0);
  });
});
