import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';

const AUDIT_PATH = '/admin/settings/audit-log';
const HEADING = 'Every change, newest first';
const PAGE_SIZE = 50;
const ALL_RECORDS = 85;
// The mock API puts this in every error message; the page must never show an API's words.
const RAW_API_TEXT = 'must never reach the page';

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`${AUDIT_PATH}${query}`);
  await page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
}
const main = (page: Page): Locator => page.getByRole('main');

/** The records on screen: table rows on a desktop, cards on a phone. */
const records = (page: Page, isMobile: boolean): Locator =>
  isMobile
    ? main(page).getByRole('list', { name: 'Audit records' }).getByRole('listitem')
    : main(page).getByRole('table', { name: 'Audit records' }).locator('tbody').getByRole('row');

async function expectSound(page: Page): Promise<void> {
  await expectNoA11yViolations(page);
  await expectNoHorizontalOverflow(page);
  await expect(main(page).getByText(RAW_API_TEXT)).toHaveCount(0);
}

test.describe('the audit log', () => {
  test('says who changed what, and how they stand today', async ({ page, signInAs, isMobile }) => {
    await signInAs('admin');
    await open(page);
    const rows = records(page, isMobile);

    await test.step('the newest record is first', async () => {
      await expect(main(page).getByRole('heading', { level: 1, name: HEADING })).toBeVisible();
      await expect(rows).toHaveCount(PAGE_SIZE);
      await expect(rows.first()).toContainText('Gave a role');
      await expect(rows.first()).toContainText('Priya Shah');
      await expect(rows.first()).toContainText('Role: Manager');
      await expectSound(page);
    });

    await test.step('people and connections that are gone are still named', async () => {
      await expect(rows.nth(1)).toContainText('Removed by directory');
      await expect(rows.nth(4)).toContainText('Deactivated');
      await expect(rows.nth(5)).toContainText('Disconnected');
      await expect(rows.nth(7)).toContainText('A deleted person');
    });

    await test.step('details name what changed, never the values', async () => {
      await expect(rows.nth(3)).toContainText('Changed: name, email');
    });

    await test.step('a record this version does not know is still shown', async () => {
      await expect(rows.nth(8)).toContainText('Certificate issued');
    });

    await test.step('a team or division is named, also once it is deleted', async () => {
      await expect(rows.nth(10)).toContainText('Where: Sales');
      await expect(rows.nth(11)).toContainText('Where: a deleted team or division');
      await expect(rows.nth(12)).toContainText('Changed: name, place in the organisation');
    });
  });

  test('pages back through older records', async ({ page, signInAs, isMobile }) => {
    await signInAs('it-admin');
    await open(page);
    const older = main(page).getByRole('button', { name: 'Next' });
    if (isMobile) {
      await expectTouchTarget(older, 'older records');
    }
    await older.click();
    await expect(page).toHaveURL(/after=/);
    await expect(records(page, isMobile)).toHaveCount(ALL_RECORDS - PAGE_SIZE);
    await expect(main(page).getByRole('region', { name: 'Audit records' })).toBeFocused();
    await expect(older).toBeDisabled();
    await main(page).getByRole('button', { name: 'Previous' }).click();
    await expect(records(page, isMobile)).toHaveCount(PAGE_SIZE);
  });

  test('narrows the log, and the view can be shared', async ({ page, signInAs, isMobile }) => {
    await signInAs('admin');
    await open(page);
    const rows = records(page, isMobile);

    await test.step('by kind of action', async () => {
      await main(page)
        .getByRole('combobox', { name: /^Actions/ })
        .click();
      await page.getByRole('option', { name: 'Roles' }).click();
      await expect(page).toHaveURL(/group=roles/);
      await expect(rows).toHaveCount(5);
      await expect(rows.nth(3)).toContainText('Where: Sales');
    });

    await test.step('by who made the change', async () => {
      await main(page)
        .getByRole('button', { name: /^Who made the change/ })
        .click();
      await page.getByRole('combobox', { name: 'Find a person' }).fill('shah');
      await page.getByRole('option', { name: /Priya Shah/ }).click();
      await expect(rows).toHaveCount(1);
      await expectSound(page);
    });

    await test.step('the same address shows the same records and names the person', async () => {
      await page.reload();
      await expect(rows).toHaveCount(1);
      await expect(
        main(page).getByRole('button', { name: /^Who made the change.*Priya Shah/ }),
      ).toBeVisible();
    });

    await test.step('clearing shows everything again', async () => {
      await main(page).getByRole('link', { name: 'Clear filters' }).click();
      await expect(rows).toHaveCount(PAGE_SIZE);
    });
  });

  test('shows what a coach may read, before and after', async ({ page, signInAs, isMobile }) => {
    await signInAs('admin');
    await open(page);
    await main(page)
      .getByRole('combobox', { name: /^Actions/ })
      .click();
    await page.getByRole('option', { name: 'AI and data' }).click();
    await expect(page).toHaveURL(/group=ai/);
    const rows = records(page, isMobile);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Changed what a coach or roleplay may read');
    await expect(rows.first()).toContainText('Discovery call coach');
    await expect(rows.first()).toContainText('May read: job role, teams, skills to work on');
    await expect(rows.first()).toContainText('Could read before: job role');
    await expectSound(page);
  });

  test('shows what the directory sync did', async ({ page, signInAs, isMobile }) => {
    await signInAs('it-admin');
    await open(page);
    await main(page)
      .getByRole('button', { name: /^Who made the change/ })
      .click();
    await page.getByRole('option', { name: 'Directory sync' }).click();
    await expect(page).toHaveURL(/who=directory/);
    await expect(records(page, isMobile).first()).toContainText('Head office directory');
  });

  test('a search that takes too long offers a shorter one', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    await signInAs('it-admin');
    await open(page, '?from=2000-01-01T00:00:00.000Z');
    await expect(main(page).getByText('That search takes too long')).toBeVisible();
    await expectSound(page);
    await main(page).getByRole('button', { name: 'Show the last 7 days' }).click();
    await expect(records(page, isMobile).first()).toContainText('Gave a role');
    await expect(main(page).getByText('That search takes too long')).toHaveCount(0);
  });

  test('says so when nothing matches', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page, '?from=2002-01-01T00:00:00.000Z&to=2002-01-02T00:00:00.000Z');
    await expect(main(page).getByText('No records match')).toBeVisible();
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
