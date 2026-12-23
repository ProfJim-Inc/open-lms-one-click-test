import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BLOCKING_IMPACTS = new Set(['serious', 'critical']);

/** Collects `console.error` lines and uncaught page errors from now on. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

/** Pixels the page is wider than the viewport (0 means no horizontal overflow). */
export function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

/** Resolves once every finite animation on the page has finished; looping ones are skipped. */
export function settleAnimations(page: Page): Promise<void> {
  return page.evaluate(async () => {
    const finite = document
      .getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(finite.map((animation) => animation.finished.catch(() => undefined)));
  });
}

/** Serious and critical axe violations inside the open overlay, scoped by a role attribute. */
export async function seriousViolations(page: Page, include: string): Promise<string[]> {
  // Mid fade-in the panel is part-transparent, so axe blends its text into the page behind it.
  await settleAnimations(page);
  const result = await new AxeBuilder({ page }).include(include).analyze();
  return result.violations
    .filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ''))
    .map(
      (violation) =>
        `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
    );
}

/** Asserts the open overlay has 0 serious or critical axe violations and records the count. */
export async function expectNoSeriousViolations(page: Page, include: string): Promise<void> {
  const violations = await seriousViolations(page, include);
  test.info().annotations.push({ type: 'axe', description: `${include}: ${violations.length}` });
  expect(violations, `axe on ${include}`).toEqual([]);
}
