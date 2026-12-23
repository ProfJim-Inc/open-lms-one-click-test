import { expect, type Locator, type Page } from '@playwright/test';
import { AdminShellPage } from '../../pages/admin-shell-page';
import { PeoplePage } from '../../pages/people-page';
import { createSignIn } from './keycloak';
import { nameOf, type Someone } from './people';

const NO_ADMIN_ACCESS = 'You do not have admin access';

/** On the add page, which gives a name and sends no invite. */
export async function addToList(page: Page, who: Someone): Promise<void> {
  const people = new PeoplePage(page);
  await people.openAdd();
  await people.field('Name').fill(nameOf(who));
  await people.field('Email').fill(who.email);
  await people.button('Add person').click();
  await expect(people.heading(nameOf(who))).toBeVisible();
}

/** With an account in Keycloak too: these people sign in straight away. */
export async function addPerson(page: Page, who: Someone): Promise<void> {
  await addToList(page, who);
  await createSignIn(who);
}

/** With the switch on the person's own page, which is open. */
export async function giveRole(page: Page, who: Someone, role: string): Promise<void> {
  const people = new PeoplePage(page);
  await people.role(role).click();
  await people.dialogButton('Give role').click();
  await expect(people.main.getByText(`${nameOf(who)} now has the ${role} role.`)).toBeVisible();
  await expect(people.role(role)).toBeChecked();
}

const openRoles = (page: Page, query: string): Promise<void> =>
  new AdminShellPage(page).openShell(`/admin/roles?role=${query}`);

export async function giveRoleOnRolesPage(page: Page, who: Someone): Promise<void> {
  const main = page.getByRole('main');
  await openRoles(page, 'manager');
  await main.getByRole('button', { name: /^Give the Manager role/ }).click();
  await page.getByRole('combobox', { name: 'Find a person' }).fill(who.first);
  await page.getByRole('option', { name: new RegExp(nameOf(who)) }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Give role' }).click();
  await expect(main.getByText(`${nameOf(who)} now has the Manager role.`)).toBeVisible();
}

export async function removeCreator(page: Page, who: Someone): Promise<void> {
  const main = page.getByRole('main');
  await openRoles(page, 'author');
  await main.getByRole('button', { name: `Remove the Creator role from ${nameOf(who)}` }).click();
  await expect(main.getByText(`${nameOf(who)} no longer has the Creator role.`)).toBeVisible();
}

/** The page is there, and says it is not for this person. */
export async function expectRefused(page: Page, paths: readonly string[]): Promise<void> {
  const shell = new AdminShellPage(page);
  for (const path of paths) {
    await shell.open(path);
    await expect(shell.heading('You do not have access to this page'), path).toBeVisible();
  }
}

export const noAdminAccess = (page: Page): Locator =>
  page.getByRole('heading', { name: NO_ADMIN_ACCESS });

/** What an admin reads when they signed in without a one-time code. */
export const adminHeldBack = (page: Page): Locator =>
  page.getByRole('heading', { name: 'Your role needs a one-time code' });
