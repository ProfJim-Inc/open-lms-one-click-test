import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { AdminShellPage } from '../../../pages/admin-shell-page';

test.skip(noMockApi, 'signs in through the mock API');

const LOGO = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 50" width="200" height="50">' +
    '<rect width="200" height="50" rx="8" fill="#ffffff"/></svg>',
);

async function setColor(page: Page, label: string, value: string): Promise<void> {
  await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
  await page.getByRole('dialog').getByRole('textbox').first().fill(value);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** What an admin's own link is drawn in, which follows the main color. */
async function linkColor(page: Page): Promise<string> {
  await page.goto('/admin');
  const link = page.getByRole('link', { name: /^See all/ }).first();
  return link.evaluate((element) => getComputedStyle(element).color);
}

const BRANDS = [
  { name: 'dark colors', main: '#7A1F2B', accent: '#C2410C' },
  { name: 'colors too pale to read', main: '#FFE600', accent: '#FFF59D' },
];
for (const { name, main, accent } of BRANDS) {
  test(`${name} recolor the admin, and every page still reads well`, async ({ page, signInAs }) => {
    await signInAs('it-admin');
    const before = await linkColor(page);
    await new AdminShellPage(page).openShell('/admin/brand');
    await setColor(page, 'Main color', main);
    await setColor(page, 'Accent color', accent);
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByText('Published. People see it')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoA11yViolations(page);
    expect(await linkColor(page)).not.toBe(before);
    for (const path of ['/admin', '/admin/people', '/admin/courses', '/admin/analytics']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoA11yViolations(page);
    }
  });
}

test('a logo and a color reach the learner screens', async ({ page, signInAs }) => {
  const icon = page.locator('head link[rel="icon"]');
  const defaultIcon = '/maker-icon.svg';
  await page.goto('/admin');
  await expect(icon).toHaveAttribute('href', defaultIcon);
  await signInAs('it-admin');
  await new AdminShellPage(page).openShell('/admin/brand');
  await expect(icon).toHaveAttribute('href', defaultIcon);

  await test.step('are chosen', async () => {
    const file = { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: LOGO };
    await page.getByLabel('Choose a logo', { exact: true }).first().setInputFiles(file);
    await expect(page.getByRole('img', { name: 'Your logo' })).toBeVisible();
    await setColor(page, 'Accent color', '#C2410C');
    await expectNoA11yViolations(page);
  });

  await test.step('are published and seen by learners', async () => {
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByText('Published. People see it')).toBeVisible();
    await expect(icon).toHaveAttribute('href', /^data:image\/png;base64,/);
    await page.goto('/courses');
    await expect(icon).toHaveAttribute('href', /^data:image\/png;base64,/);
    const logo = page.locator('header img').first();
    await expect(logo).toHaveAttribute('src', /\/learner-api\/me\/logo\?v=/);
    const solid = await page
      .locator('[data-menu]')
      .first()
      .evaluate((shell) => getComputedStyle(shell).getPropertyValue('--solid'));
    expect(solid.trim()).toBe('#C2410C');
    await expectNoA11yViolations(page);
  });

  await test.step('removing the logo restores the default for both views', async () => {
    await new AdminShellPage(page).openShell('/admin/brand');
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByText('Published. People see it')).toBeVisible();
    await expect(icon).toHaveAttribute('href', defaultIcon);
    await page.goto('/courses');
    await expect(icon).toHaveAttribute('href', defaultIcon);
  });
});
