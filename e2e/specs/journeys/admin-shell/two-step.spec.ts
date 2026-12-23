import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { atEverySize } from '../../../helpers/every-size';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { expectTouchTarget } from '../../../helpers/targets';
import { AdminShellPage, HOME_HEADING } from '../../../pages/admin-shell-page';

test.skip(noMockApi, 'signs in through the mock API');

const SIGN_IN = '/auth/sign-in';
const RETURN_PAGE = '/admin/two-step';
const NEEDS_CODE = 'Your role needs a one-time code';
const NOTICE =
  'You have admin sections waiting. They open when you sign in with a one-time code. If you are not asked for one, ask whoever runs sign-in here.';
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';
const SEE_OTHER = [303, 307];

test('a new admin without a one-time code is sent through sign-in once', async ({
  page,
  signInAs,
}) => {
  await signInAs('admin-without-code');
  await test.step('any admin page sends them to sign-in, to come back outside the shell', async () => {
    const answer = await page.request.get('/admin/people', { maxRedirects: 0 });
    expect(SEE_OTHER).toContain(answer.status());
    expect(answer.headers().location).toBe(
      `${SIGN_IN}?returnTo=${encodeURIComponent(RETURN_PAGE)}`,
    );
  });
  await test.step('the browser leaves the admin area for sign-in', async () => {
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === SIGN_IN);
    await page.goto('/admin');
    expect(new URL((await sent).url()).searchParams.get('returnTo')).toBe(RETURN_PAGE);
    await expect(page).not.toHaveURL(/\/admin(\/|$)/);
  });
});

test('asked for no code on that try, they read why and who can help, and are not sent again', async ({
  page,
  signInAs,
}) => {
  const shell = new AdminShellPage(page);
  await signInAs('admin-without-code');
  const response = await shell.open(RETURN_PAGE);
  expect(response?.status()).toBe(200);
  expect(response?.request().redirectedFrom()).toBeNull();
  await expect(page).toHaveURL(new RegExp(`${RETURN_PAGE}$`));
  await expect(shell.heading(NEEDS_CODE)).toBeVisible();
  await expect(page).toHaveTitle(`${NEEDS_CODE} · Open LMS admin`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Go to my learning' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByText(RAW_API_TEXT)).toHaveCount(0);
  await atEverySize(page, async () => {
    await expect(shell.heading(NEEDS_CODE)).toBeInViewport();
  });
});

test('a school account without a code is told why at once, and sent nowhere', async ({
  page,
  signInAs,
}) => {
  const shell = new AdminShellPage(page);
  await signInAs('school-admin-without-code');
  const response = await shell.open('/admin/people');
  expect(response?.request().redirectedFrom()).toBeNull();
  await expect(page).toHaveURL(/\/admin\/people$/);
  await expect(shell.heading(NEEDS_CODE)).toBeVisible();
});

test('once the code was entered, the way back from sign-in opens the admin home', async ({
  page,
  signInAs,
}) => {
  const shell = new AdminShellPage(page);
  await signInAs('admin');
  await shell.open(RETURN_PAGE);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(shell.heading(HOME_HEADING)).toBeVisible();
  await expect(shell.main.getByText(NOTICE)).toHaveCount(0);
});

test('an admin who is also a manager gets in, and is told admin sections are waiting', async ({
  page,
  signInAs,
  isMobile,
}) => {
  const shell = new AdminShellPage(page);
  await signInAs('manager-without-code');
  await shell.openShell('/admin/people?status=active');
  await expect(shell.heading('Your people')).toBeVisible();
  await expect(shell.main.getByRole('link', { name: /Asha Rao/ }).first()).toBeVisible();
  const notice = shell.main.getByText(NOTICE);
  const enterCode = shell.main.getByRole('button', { name: 'Enter code' });
  await test.step('the notice is the first thing on the page, on every page', async () => {
    await expect(notice).toBeVisible();
    const noticeTop = (await notice.boundingBox())?.y ?? Infinity;
    const headingTop = (await shell.heading('Your people').boundingBox())?.y ?? 0;
    expect(noticeTop).toBeLessThan(headingTop);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });
  await test.step('it fits and can be tapped at every size', async () => {
    await atEverySize(page, async () => {
      await expect(enterCode).toBeVisible();
    });
    if (isMobile) {
      await expectTouchTarget(enterCode, 'enter code button');
    }
  });
  await test.step('its button goes through sign-in and back to this page, filters and all', async () => {
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === SIGN_IN);
    await enterCode.click();
    expect(new URL((await sent).url()).searchParams.get('returnTo')).toBe(
      '/admin/people?status=active',
    );
  });
});

test('a manager whose roles are all there sees no notice', async ({ page, signInAs }) => {
  const shell = new AdminShellPage(page);
  await signInAs('manager');
  await shell.open('/admin/people');
  await expect(shell.heading('Your people')).toBeVisible();
  await expect(shell.main.getByText(NOTICE)).toHaveCount(0);
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
});
