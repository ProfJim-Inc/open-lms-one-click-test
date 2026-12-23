import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { controlPolicies } from '../../../helpers/context-policy-api';
import { atEverySize } from '../../../helpers/every-size';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';
import { COURSES } from '../../../mock-api/courses-data';

const HEADING = 'What it may read';
const coursePath = (id: string): string => `/admin/courses/${id}`;
const COACH = coursePath(COURSES.coach);
const PLANNER = coursePath(COURSES.planner);
const ROLEPLAY = coursePath(COURSES.roleplay);
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';

const main = (page: Page): Locator => page.getByRole('main');
const heading = (page: Page, name: string): Locator =>
  main(page).getByRole('heading', { level: 1, name });
/** The row on the course's own page. */
const row = (page: Page): Locator => main(page).getByRole('region', { name: HEADING });
const change = (page: Page): Locator => row(page).getByRole('link', { name: /^Change/ });
const toggle = (page: Page, name: string): Locator => main(page).getByRole('switch', { name });

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
}

async function expectSound(page: Page): Promise<void> {
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await expect(main(page).getByText(RAW_API_TEXT)).toHaveCount(0);
}

test('an admin decides what a coach and a roleplay may read', async ({
  page,
  signInAs,
  request,
  isMobile,
}) => {
  test.slow();
  // An admin does not set up the platform, but does decide what learner data is shared.
  const token = await signInAs('admin');

  await test.step('nothing is shared until it is allowed', async () => {
    await open(page, PLANNER);
    await expect(row(page)).toContainText('May read: job role, deals');
    await open(page, ROLEPLAY);
    await expect(row(page)).toContainText('Nothing shared');
    await open(page, COACH);
    await expect(row(page)).toContainText('Nothing shared');
    if (isMobile) {
      await expectTouchTarget(change(page), 'the way to the switches');
    }
    await atEverySize(page, async () => {
      await expect(change(page)).toBeVisible();
    });
  });

  await test.step('one switch at a time, saved as it is used', async () => {
    await change(page).click();
    await expect(heading(page, HEADING)).toBeVisible();
    await expect(main(page).getByRole('switch')).toHaveCount(3);
    if (isMobile) {
      await expectTouchTarget(toggle(page, 'Job role'), 'a switch');
    }
    await toggle(page, 'Job role').click();
    await expect(main(page).getByText('Saved.', { exact: true })).toBeVisible();
    await expect(toggle(page, 'Job role')).toBeChecked();
    await expect(toggle(page, 'Teams')).not.toBeChecked();
    await expectSound(page);
    await page.reload();
    await expect(toggle(page, 'Job role')).toBeChecked();
  });

  await test.step('a change that was not saved is put back, with a reason', async () => {
    await controlPolicies(request, token, { fail: 'broken' });
    await toggle(page, 'Teams').click();
    await expect(main(page).getByRole('alert')).toContainText('Not saved.');
    await expect(toggle(page, 'Teams')).not.toBeChecked();
    await expectSound(page);
  });

  await test.step('a change with no answer offers to look again', async () => {
    await controlPolicies(request, token, { fail: 'lost' });
    await toggle(page, 'Teams').click();
    await expect(main(page).getByRole('alert')).toContainText('could not tell');
    await main(page).getByRole('button', { name: 'Reload' }).click();
    await expect(toggle(page, 'Teams')).toBeChecked();
    await controlPolicies(request, token, { fail: null });
  });

  await test.step('the course says what is shared now', async () => {
    await main(page).getByRole('link', { name: 'Giving feedback with a coach' }).click();
    await expect(row(page)).toContainText('May read: job role, teams');
  });

  await test.step('a field from a connected tool can be turned off', async () => {
    await open(page, PLANNER);
    await change(page).click();
    await toggle(page, 'Deals').click();
    await expect(main(page).getByText('Saved.', { exact: true })).toBeVisible();
    await expect(toggle(page, 'Deals')).not.toBeChecked();
    await atEverySize(page, async () => {
      await toggle(page, 'Deals').scrollIntoViewIfNeeded();
      await expect(toggle(page, 'Deals')).toBeInViewport({ ratio: 0.98 });
      // Back to the top: a link half under the sticky phone bar would be measured as too small.
      await page.evaluate(() => window.scrollTo(0, 0));
    });
  });

  await test.step('a policy that cannot be read says so instead of "nothing shared"', async () => {
    await controlPolicies(request, token, { fail: 'broken' });
    await open(page, COACH);
    await expect(row(page)).toContainText('could not be read');
    await expect(main(page).getByText('Nothing shared')).toHaveCount(0);
    await change(page).click();
    await expect(main(page).getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(main(page).getByRole('switch')).toHaveCount(0);
    await expectSound(page);
    await controlPolicies(request, token, { fail: null });
  });

  await test.step('a link to the old address still leads there', async () => {
    await open(page, `/admin/settings/ai/${COURSES.coach}`);
    await expect(page).toHaveURL(`${COACH}/may-read`);
    await expect(toggle(page, 'Teams')).toBeChecked();
  });

  await test.step('a creator has the course page without it', async () => {
    await signInAs('author');
    await open(page, COACH);
    await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
    await expect(row(page)).toHaveCount(0);
    await open(page, `${COACH}/may-read`);
    await expect(heading(page, 'You do not have access to this page')).toBeVisible();
  });
});
