import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectTouchTarget } from '../../../helpers/targets';

const AUDIT_PATH = '/admin/settings/audit-log';
const PAGE_SIZE = 50;

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`${AUDIT_PATH}${query}`);
  await page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
}
const exportButton = (page: Page) =>
  page.getByRole('main').getByRole('button', { name: 'Export CSV' });

async function exported(page: Page): Promise<{ name: string; records: string[] }> {
  const saved = page.waitForEvent('download');
  await exportButton(page).click();
  const file = await saved;
  const [, ...records] = (await readFile(await file.path(), 'utf8')).trimEnd().split('\r\n');
  return { name: file.suggestedFilename(), records };
}

test.describe('the audit log as a file', () => {
  test('holds every record the filters leave, not only this page', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    await signInAs('admin');
    await open(page);
    if (isMobile) {
      await expectTouchTarget(exportButton(page), 'Export CSV');
    }
    const all = await exported(page);
    expect(all.name).toMatch(/^audit-log-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(all.records.length).toBeGreaterThan(PAGE_SIZE);

    await open(page, '?group=roles');
    const roles = await exported(page);
    expect(roles.records).toHaveLength(5);
    expect(roles.records.every((record) => record.includes('role'))).toBe(true);
  });

  test('cannot be asked for when there is nothing in it', async ({ page, signInAs }) => {
    await signInAs('it-admin');
    await open(page, '?from=2002-01-01T00:00:00.000Z&to=2002-01-02T00:00:00.000Z');
    await expect(exportButton(page)).toBeDisabled();
  });

  test('is not given to a manager who asks for its address', async ({ page, signInAs }) => {
    await signInAs('manager');
    await open(page);
    // Not from the page itself: a refused request there fails the test.
    const answer = await page.request.get(`${AUDIT_PATH}/export`);
    expect(answer.status()).toBe(403);
  });
});
