import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { noMockApi } from '../../../helpers/mock-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { AdminShellPage } from '../../../pages/admin-shell-page';

test.skip(noMockApi, 'signs in through the mock API');

const NEEDS_CODE = 'Your role needs a one-time code';

/** Opens the learner's home, then the account menu. */
async function openMenu(page: Page) {
  await page.goto('/');
  await page.getByRole('banner').locator('summary').click();
  return page.getByRole('link', { name: 'Admin area' });
}

test('a new admin without a one-time code gets from the learner home to sign-in for the code', async ({
  page,
  signInAs,
}) => {
  test.slow();
  await signInAs('admin-without-code');
  const adminArea = await openMenu(page);
  await atEverySize(page, async () => {
    await expect(adminArea).toBeInViewport({ ratio: 1 });
    await expectTouchTarget(adminArea, 'Admin area');
  });
  const sent = page.waitForRequest(
    (request) => new URL(request.url()).pathname === '/auth/sign-in',
  );
  await adminArea.click();
  expect(new URL((await sent).url()).searchParams.get('returnTo')).toBe('/admin/two-step');
});

test('a new admin from a school sign-in gets from the learner home to who can help', async ({
  page,
  signInAs,
}) => {
  await signInAs('school-admin-without-code');
  await (await openMenu(page)).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(new AdminShellPage(page).heading(NEEDS_CODE)).toBeVisible();
});
