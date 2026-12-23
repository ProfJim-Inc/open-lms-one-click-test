import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';

test.skip(noMockApi, 'signs in through the mock API');

/** A picture made by the browser, larger than a screen, as a photo would be. */
async function photo(page: Page): Promise<Buffer> {
  const address = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 1800;
    const pen = canvas.getContext('2d');
    if (pen) {
      pen.fillStyle = '#ffffff';
      pen.fillRect(0, 0, 3000, 1800);
    }
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(address.split(',')[1] ?? '', 'base64');
}

/** The picture the learner's screens are drawn on, as the browser worked it out. */
const behind = (page: Page) =>
  page
    .locator('[data-menu]')
    .first()
    .evaluate((shell) => getComputedStyle(shell, '::before').backgroundImage);

const OWN = /\/learner-api\/me\/background\?v=/;

test('an admin changes the picture learners see, then goes back', async ({ page, signInAs }) => {
  await signInAs('it-admin');
  await page.goto('/admin/brand');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Your logo, your colors' }),
  ).toBeVisible();

  await test.step('a file that is no picture is refused in words', async () => {
    const text = { name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') };
    await page.locator('input[type=file]').last().setInputFiles(text);
    await expect(page.getByText('This file could not be read as a picture')).toBeVisible();
  });

  await test.step('a picture is previewed, then saved', async () => {
    const buffer = await photo(page);
    const file = { name: 'office.png', mimeType: 'image/png', buffer };
    await page.locator('input[type=file]').last().setInputFiles(file);
    await expect(page.getByRole('img', { name: 'The background picture' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByText('Published. People see it')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  await test.step('it is behind the learner screens, and they still read well', async () => {
    await page.goto('/courses');
    expect(await behind(page)).toMatch(OWN);
    await expectNoA11yViolations(page);
  });

  await test.step('the standard picture comes back', async () => {
    await page.goto('/admin/brand');
    await page.getByRole('button', { name: 'Use the standard picture' }).click();
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(page.getByText('Published. People see it')).toBeVisible();
    await page.goto('/courses');
    expect(await behind(page)).not.toMatch(OWN);
  });
});

test('a manager cannot open the page', async ({ page, signInAs }) => {
  await signInAs('manager');
  await page.goto('/admin/brand');
  await expect(page.locator('input[type=file]')).toHaveCount(0);
});
