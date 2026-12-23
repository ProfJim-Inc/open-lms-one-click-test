import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/** True when the focused element sits inside the given container. */
export function focusInside(container: Locator): Promise<boolean> {
  return container.evaluate((node) => node.contains(document.activeElement));
}

/** Presses Tab (or Shift+Tab) `count` times and asserts focus never leaves the container. */
export async function expectTabContained(
  page: Page,
  container: Locator,
  count = 12,
  key = 'Tab',
): Promise<void> {
  for (let step = 0; step < count; step += 1) {
    await page.keyboard.press(key);
    expect(await focusInside(container), `${key} #${step + 1} left the container`).toBe(true);
  }
}

/** Whether the document is scroll-locked (overflow hidden on html or body). */
export function isScrollLocked(page: Page): Promise<boolean> {
  return page.evaluate(() =>
    [document.documentElement, document.body].some(
      (node) => getComputedStyle(node).overflow === 'hidden',
    ),
  );
}
