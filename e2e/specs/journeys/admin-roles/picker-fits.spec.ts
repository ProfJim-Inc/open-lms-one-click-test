import type { Locator } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { EDGE_SIZES, SIZES } from '../../../helpers/sizes';

/** How many pixels of a result its list or the window cuts off. */
const cutOff = (result: Locator): Promise<number> =>
  result.evaluate((row) => {
    const list = row.closest('[role="listbox"]') ?? row;
    const { top, bottom } = row.getBoundingClientRect();
    const frame = list.getBoundingClientRect();
    const shownTop = Math.max(top, frame.top, 0);
    const shownBottom = Math.min(bottom, frame.bottom, window.innerHeight);
    return Math.round(bottom - top - Math.max(0, shownBottom - shownTop));
  });

test.describe('the person picker on the roles screen', () => {
  test('shows the whole of a result at every size', async ({ page, signInAs }) => {
    test.slow();
    await signInAs('it-admin');
    await page.goto('/admin/roles?role=author');
    const trigger = page.getByRole('main').getByRole('button', { name: /^Give the Creator role/ });
    const search = page.getByRole('combobox', { name: 'Find a person' });
    const result = page.getByRole('option', { name: /Grace Mbeki/ });

    for (const { name, width, height } of [...EDGE_SIZES, ...SIZES]) {
      await test.step(`${name}, ${width} x ${height}`, async () => {
        await page.setViewportSize({ width, height });
        // The middle of the window leaves the least room above and below.
        await trigger.evaluate((element) => element.scrollIntoView({ block: 'center' }));
        await trigger.click();
        await search.fill('mbeki');
        await expect(result).toBeVisible();
        await expect(search).toBeInViewport();
        await expect.poll(() => cutOff(result), `${name}: pixels of the result cut off`).toBe(0);
        await page.keyboard.press('Escape');
        await expect(search).toHaveCount(0);
      });
    }
  });
});
