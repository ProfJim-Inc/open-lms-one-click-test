import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { exampleCard, openGroup } from './helpers/playground';

interface LabelFit {
  buttonWidth: number;
  labelScroll: number;
  labelClient: number;
}

const labelFit = (button: Locator): Promise<LabelFit> =>
  button.evaluate((element) => {
    const label = element.querySelector(':scope > span:last-of-type') as HTMLElement;
    return {
      buttonWidth: element.getBoundingClientRect().width,
      labelScroll: label.scrollWidth,
      labelClient: label.clientWidth,
    };
  });

for (const [idle, busy] of [
  ['Make path', 'Making'],
  ['Delete', 'Delete'],
] as const) {
  test(`Button: "${idle}" shows its whole busy label beside the spinner, never narrower`, async ({
    page,
  }) => {
    await openGroup(page, 'Actions');
    await page.evaluate(() => document.fonts.ready);
    const card = exampleCard(page, 'Button', 'Busy label');
    const button = card.getByRole('button', { name: idle, exact: true });
    const before = await labelFit(button);
    await button.click();
    const pending = card.locator('button[aria-busy="true"]', { hasText: busy });
    await expect(pending).toBeVisible();
    const after = await labelFit(pending);
    expect(after.labelScroll, 'busy label is cut').toBeLessThanOrEqual(after.labelClient);
    expect(after.buttonWidth).toBeGreaterThanOrEqual(before.buttonWidth - 0.5);
  });
}

for (const example of ['Busy label', 'Busy label in a parent sized by its content']) {
  test(`Button: a busy label that fits keeps the idle width (${example})`, async ({ page }) => {
    await openGroup(page, 'Actions');
    await page.evaluate(() => document.fonts.ready);
    const card = exampleCard(page, 'Button', example);
    const button = card.getByRole('button', { name: 'Create organisation', exact: true });
    const before = await labelFit(button);
    await button.click();
    const after = await labelFit(card.locator('button[aria-busy="true"]', { hasText: 'Creating' }));
    expect(Math.abs(after.buttonWidth - before.buttonWidth)).toBeLessThanOrEqual(0.5);
  });
}

test('Button: a full-width busy button stays inside a 320 px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openGroup(page, 'Actions');
  await page.evaluate(() => document.fonts.ready);
  const card = exampleCard(page, 'Button', 'Busy label, full width');
  await card.getByRole('button', { name: 'Make path', exact: true }).click();
  const busy = card.locator('button[aria-busy="true"]', { hasText: 'Making' });
  await expect(busy).toBeVisible();
  const { right, edge } = await busy.evaluate((element) => ({
    right: element.getBoundingClientRect().right,
    edge: element.parentElement!.getBoundingClientRect().right,
  }));
  expect(right).toBeLessThanOrEqual(edge + 0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
