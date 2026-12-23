import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';

test('a signed-out learner gets the sign-in page, at every size', async ({ page }) => {
  await page.goto('/courses');
  await expect(page).toHaveURL('/courses');
  const title = page.getByRole('heading', { level: 1, name: 'Sign in to keep learning' });
  const next = page.getByRole('button', { name: 'Continue' });
  await expect(title).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.locator('form').first().locator('input[name="returnTo"]')).toHaveValue(
    '/courses',
  );
  await page.evaluate(() => document.fonts.ready);
  await expectNoA11yViolations(page);

  for (const [width, height] of [
    [320, 568],
    [536, 643],
    [844, 390],
    [768, 1024],
    [1366, 768],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expectNoHorizontalOverflow(page);
    await next.scrollIntoViewIfNeeded();
    await expect(next).toBeInViewport({ ratio: 1 });
    await expectTouchTarget(next, 'Continue');
  }
});
