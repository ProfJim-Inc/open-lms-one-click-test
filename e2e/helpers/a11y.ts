import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { cutByBar, type Edges } from './under-bar';

/** WCAG 2.2 level AA, including the A and AA rules carried over from 2.0 and 2.1. */
export const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Until nothing is fading in or out: text halfway through a fade has no real contrast. */
async function untilStill(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // One that follows the scrolling, not the time, never ends either.
    const ending = document
      .getAnimations()
      .filter(({ timeline }) => timeline === document.timeline)
      .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.allSettled(ending.map((animation) => animation.finished));
  });
  await expect(page.locator('[data-state="closing"]')).toHaveCount(0);
}

type Violations = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'];
type Found = Violations[number]['nodes'][number];

const TARGET_SIZE = 'target-size';

/** The bars that stay in sight while the page scrolls: the app's own, and one with a page's buttons. */
const stuckBars = (page: Page): Promise<Edges[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll('header, main div')]
      .filter((bar) => getComputedStyle(bar).position === 'sticky')
      .map((bar) => {
        const { top, bottom } = bar.getBoundingClientRect();
        return { top, bottom };
      }),
  );

/** Measured in the page as it stands. A control that cannot be measured stays a finding. */
async function isCutByBar(page: Page, found: Found, bars: readonly Edges[]): Promise<boolean> {
  const [selector] = found.target;
  const box = typeof selector === 'string' ? await page.locator(selector).boundingBox() : null;
  return (
    box !== null && bars.some((bar) => cutByBar({ top: box.y, bottom: box.y + box.height }, bar))
  );
}

/**
 * A control scrolled partly under a sticky bar reads to axe as too small a target. It is
 * reached by scrolling, and only the page's length decides where it lands, so that one finding
 * was a lottery. Every other finding stays, a control that is too small in plain view included.
 */
async function withoutBarCuts(page: Page, violations: Violations): Promise<Violations> {
  const sized = violations.find((violation) => violation.id === TARGET_SIZE);
  if (sized === undefined) {
    return violations;
  }
  const bars = await stuckBars(page);
  const cut = await Promise.all(sized.nodes.map((found) => isCutByBar(page, found, bars)));
  const nodes = sized.nodes.filter((_found, index) => !cut[index]);
  const others = violations.filter((violation) => violation !== sized);
  return nodes.length > 0 ? [...others, { ...sized, nodes }] : others;
}

export async function expectNoA11yViolations(page: Page): Promise<void> {
  // Next.js takes the old title away a moment before it adds the new page's; one must arrive.
  await expect(page).toHaveTitle(/\S/);
  await untilStill(page);
  // After a change the page loads again and has no title for a moment, so it is checked at the end.
  const axe = new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).disableRules(['document-title']);
  const found = await axe.analyze();
  await expect(page).toHaveTitle(/\S/);
  const violations = await withoutBarCuts(page, found.violations);
  const summary = violations.map(
    (violation) => `${violation.id} (${violation.nodes.length}): ${violation.help}`,
  );
  expect(summary, 'axe WCAG 2.2 AA violations').toEqual([]);
}
