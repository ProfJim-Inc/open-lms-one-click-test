import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { expectNoSharedTaps, expectTouchTarget } from '../../../helpers/targets';

const AUDIT_PATH = '/admin/settings/audit-log';
const CAPTION = 'Audit records';

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`${AUDIT_PATH}${query}`);
  await page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
}

test.describe('the audit log at every size', () => {
  test('one form of the records, the filters and the way to older ones', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    test.slow();
    await signInAs('it-admin');
    await open(page);
    const main = page.getByRole('main');
    const filters = main.getByRole('button', { name: /^(Who made the change|Changes made to)/ });
    const next = main.getByRole('button', { name: 'Next' });
    await atEverySize(page, async () => {
      const forms = main
        .getByRole('table', { name: CAPTION })
        .or(main.getByRole('list', { name: CAPTION }))
        .filter({ visible: true });
      await expect(forms).toHaveCount(1);
      await expect(filters).toHaveCount(2);
      await next.scrollIntoViewIfNeeded();
      await expect(next).toBeInViewport({ ratio: 0.98 });
      if (isMobile) {
        await expectTouchTarget(next, 'the way to older records');
        await expectTouchTarget(filters.first(), 'a filter');
      }
    });
  });

  test('a card on a phone has lines of one height, and names a thumb can hit', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    test.skip(!isMobile, 'a wide page has a table');
    await signInAs('it-admin');
    await open(page);
    const list = page.getByRole('list', { name: CAPTION });
    const names = list.getByRole('link');
    await expectTouchTarget(names.first(), 'a name');
    await expectNoSharedTaps(names);
    const heights = await list
      .getByText(/^(Who|What)$/)
      .evaluateAll((terms) => terms.map((term) => term.parentElement?.clientHeight));
    expect(heights.length).toBeGreaterThan(2);
    expect(new Set(heights.slice(0, 2)).size).toBe(1);
    expect(Math.min(...heights.map(Number))).toBe(heights[0]);
  });

  test('what a change was made to is said once, whatever the width', async ({ page, signInAs }) => {
    test.slow();
    await signInAs('it-admin');
    await open(page);
    const removed = page
      .getByRole('main')
      .getByText('Removed by directory')
      .filter({ visible: true });
    await atEverySize(page, async () => {
      await expect(removed).toHaveCount(1);
    });
  });

  test('the search that takes too long keeps its way out on screen', async ({ page, signInAs }) => {
    test.slow();
    await signInAs('it-admin');
    await open(page, '?from=2000-01-01T00:00:00.000Z');
    const shorter = page.getByRole('button', { name: 'Show the last 7 days' });
    await atEverySize(page, async () => {
      await shorter.scrollIntoViewIfNeeded();
      await expect(shorter).toBeInViewport({ ratio: 0.98 });
    });
  });
});
