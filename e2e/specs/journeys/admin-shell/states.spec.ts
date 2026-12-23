import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { meCalls, noMockApi } from '../../../helpers/mock-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { BROKEN_REQUEST_ID, type Persona } from '../../../mock-api/personas';
import { ADMIN_SIGN_IN, AdminShellPage, HOME_HEADING } from '../../../pages/admin-shell-page';

test.skip(noMockApi, 'signs in through the mock API');

const HTTP_OK = 200;
const NARROWEST = { width: 320, height: 640 };
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';

// The title in the tab, and the heading on the page where that says something else.
const STATES: readonly [Persona, string, RegExp?][] = [
  ['expired', 'You are signed out', ADMIN_SIGN_IN],
  ['not-registered', 'You are not on the list yet'],
  ['email-not-verified', 'Confirm your email address first'],
  ['deactivated', 'Your account is turned off'],
  ['forbidden', 'You do not have admin access'],
  ['learner', 'You do not have admin access'],
  ['school-admin-without-code', 'Your role needs a one-time code'],
  ['auth-down', 'The sign-in server is not answering'],
  ['unreachable', 'We could not reach the server'],
  ['broken', 'Something went wrong'],
];

for (const [persona, title, heading = title] of STATES) {
  test(`${persona}: the admin area shows "${title}" and nothing else`, async ({
    page,
    signInAs,
  }) => {
    const shell = new AdminShellPage(page);
    await signInAs(persona);
    const response = await shell.open('/admin/people');
    expect(response?.status()).toBe(HTTP_OK);
    await expect(shell.heading(heading)).toBeVisible();
    if (persona !== 'expired') {
      const card = shell.heading(heading).locator('..');
      await expect(card).toHaveCSS('justify-items', 'center');
      await expect(card).toHaveCSS('text-align', 'center');
    }
    await expect(page).toHaveTitle(`${title} · Open LMS admin`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByText('People', { exact: true })).toHaveCount(0);
    await expect(page.getByText(RAW_API_TEXT)).toHaveCount(0);
    await expectNoA11yViolations(page);
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize(NARROWEST);
    await expectNoHorizontalOverflow(page);
  });
}

test('an unexpected answer shows a reference to quote, not the error', async ({
  page,
  signInAs,
}) => {
  await signInAs('broken');
  await page.goto('/admin');
  await expect(page.getByText(BROKEN_REQUEST_ID)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy reference' })).toBeVisible();
});

test('"Try again" asks the API again', async ({ page, request, signInAs, isMobile }) => {
  const shell = new AdminShellPage(page);
  const token = await signInAs('auth-down');
  await shell.open();
  const retry = page.getByRole('button', { name: 'Try again' });
  if (isMobile) {
    await expectTouchTarget(retry, 'try again button');
  }
  const before = await meCalls(request, token);
  await retry.click();
  await expect.poll(() => meCalls(request, token)).toBeGreaterThan(before);
  await expect(page.getByRole('status')).toHaveText('That did not work. You can try again.');
  await expect(shell.heading('The sign-in server is not answering')).toBeVisible();
});

test('a person with no admin access is pointed to their learning', async ({ page, signInAs }) => {
  await signInAs('learner');
  await page.goto('/admin');
  const link = page.getByRole('link', { name: 'Go to my learning' });
  await expectTouchTarget(link, 'learning link');
  await link.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
});

test('a manager who types the address of a page they may not open is refused', async ({
  page,
  request,
  signInAs,
}) => {
  const shell = new AdminShellPage(page);
  const token = await signInAs('manager');
  await test.step('the refused page asks the API once, and fetches no other page ahead', async () => {
    await shell.openShell('/admin/roles');
    await expect(shell.main.getByRole('link', { name: 'Go to Home' })).toBeInViewport();
    await page.waitForLoadState('networkidle');
    expect(await meCalls(request, token)).toBe(1);
  });
  for (const path of ['/admin/roles', '/admin/courses', '/admin/settings/audit-log']) {
    const response = await shell.open(path);
    expect(response?.status()).toBe(HTTP_OK);
    await expect(shell.heading('You do not have access to this page')).toBeVisible();
    await expect(page).toHaveTitle('No access · Open LMS admin');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  }
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await shell.main.getByRole('link', { name: 'Go to Home' }).click();
  await expect(shell.heading(HOME_HEADING)).toBeVisible();
});

test('role and permission names this build does not know are ignored', async ({
  page,
  signInAs,
}) => {
  const shell = new AdminShellPage(page);
  await signInAs('newer-api');
  await shell.open();
  await expect(shell.heading(HOME_HEADING)).toBeVisible();
  await expect(shell.accountButton('noor.haddad@example.org')).toBeVisible();
  await shell.open('/admin/roles');
  await expect(shell.heading('You do not have access to this page')).toBeVisible();
});

test('an address nothing lives at says so, but only to a person with admin access', async ({
  page,
  signInAs,
}) => {
  const shell = new AdminShellPage(page);
  await signInAs('manager');
  await shell.open('/admin/nothing-here');
  await expect(shell.heading('This page does not exist')).toBeVisible();
  await expect(page).toHaveTitle('Page not found · Open LMS admin');
  const html = await (await page.request.get('/admin/nothing-here')).text();
  expect(html, 'the page is in the HTML, not only drawn by script').toContain(
    'This page does not exist',
  );
  await expect(shell.menu.locator('[aria-current="page"]')).toHaveCount(0);
  await expectNoA11yViolations(page);

  await page.context().clearCookies();
  await shell.open('/admin/nothing-here');
  await expect(shell.heading(ADMIN_SIGN_IN)).toBeVisible();
  await expect(page.getByText('This page does not exist')).toHaveCount(0);
});

test('the admin area without a token is the signed-out page', async ({ page }) => {
  const shell = new AdminShellPage(page);
  for (const path of ['/admin', '/admin/people', '/admin/roles']) {
    await shell.open(path);
    await expect(shell.heading(ADMIN_SIGN_IN)).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  // The email has a form, and so do Google and the company sign-in. Each comes back to this page.
  const returnTo = page.locator('input[name="returnTo"]');
  await expect(returnTo).not.toHaveCount(0);
  for (const field of await returnTo.all()) {
    await expect(field).toHaveValue('/admin/roles');
  }
});
