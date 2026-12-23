import { expect, type Locator, type Page } from '@playwright/test';
import { AdminShellPage } from '../../pages/admin-shell-page';
import { bothSizes } from './pictures';

const NAME = 'North School';

const setupNotice = (page: Page): Locator =>
  page.getByRole('main').getByRole('link', { name: 'Open setup' });

/** Once the whole page has arrived: the notice comes last. */
export async function expectNoNotice(page: Page): Promise<void> {
  await new AdminShellPage(page).openShell('/admin');
  await expect(setupNotice(page)).toHaveCount(0);
}

const heading = (page: Page, name: string): Locator =>
  page.getByRole('heading', { level: 1, name });

/** The first visit opens it without being asked. */
export async function expectSetupOpen(page: Page): Promise<void> {
  await expect(heading(page, 'How should people sign in?')).toBeVisible();
  await expect(page).toHaveURL('/admin/setup');
}

/** A person reads the question first. The page ignores a second press within 0.4 seconds. */
async function press(page: Page, button: string, next: string): Promise<void> {
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: button }).click();
  await expect(heading(page, next)).toBeVisible();
}

/** Goes back from the first question. Home offers it from then on, and opens it no more. */
export async function putSetupOff(page: Page): Promise<void> {
  await expectSetupOpen(page);
  await bothSizes(page, 'setup-first-question');
  await page.waitForTimeout(1000);
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL('/admin');
  await expect(setupNotice(page)).toBeVisible();
  await new AdminShellPage(page).openShell('/admin');
  await expect(setupNotice(page)).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL('/admin');
}

export async function finishSetup(page: Page): Promise<void> {
  const name = page.getByRole('textbox', { name: 'Organisation name' });
  await new AdminShellPage(page).openShell('/admin');
  await setupNotice(page).click();
  await expectSetupOpen(page);
  await page.getByRole('radio', { name: 'Email and password' }).check();
  await press(page, 'Continue', 'Name your organisation');
  await name.fill(NAME);
  await bothSizes(page, 'setup-name');
  await press(page, 'Continue', 'How should people get in?');
  // Reloading half way loses no answer.
  await page.reload();
  await page.getByRole('radio', { name: 'Link on first sign-in' }).check();
  await bothSizes(page, 'setup-people');
  await press(page, 'Continue', 'What do you want to start with?');
  await page.getByRole('radio', { name: 'Upload files' }).check();
  await bothSizes(page, 'setup-content');
  await press(page, 'Finish setup', `Setup saved for ${NAME}`);
  await bothSizes(page, 'setup-saved');
}

/** Home no longer asks for it, and the answers are there to change. */
export async function expectSetupKept(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Go to admin home' }).click();
  await expect(page).toHaveURL('/admin');
  await expectNoNotice(page);
  await page.goto('/admin/setup');
  await expect(page.getByRole('radio', { name: 'Email and password' })).toBeChecked();
  await press(page, 'Continue', 'Name your organisation');
  await expect(page.getByRole('textbox', { name: 'Organisation name' })).toHaveValue(NAME);
}
