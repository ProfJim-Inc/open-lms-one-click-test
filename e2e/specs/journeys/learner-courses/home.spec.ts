import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/learner';
import { change } from '../../../helpers/learning';
import { expectTouchTarget } from '../../../helpers/targets';
import { LearnerPage } from '../../../pages/learner-page';

const TWO_ROWS_ON_A_PHONE = 2 * 128 + 12;

/** The cards of the open page: the others keep their place, unseen. */
const cardsOf = (page: Page): Locator =>
  page.getByRole('list', { name: 'Your courses' }).getByRole('listitem');

const rowsOf = (cards: Locator): Promise<number> =>
  cards.evaluateAll((all) => new Set(all.map((card) => card.getBoundingClientRect().top)).size);

const heightOf = async (part: Locator): Promise<number> => (await part.boundingBox())?.height ?? 0;

test.describe('the home of a learner with no skills', () => {
  test('shows two rows at every width, with arrows for the courses that do not fit', async ({
    page,
    request,
    signInAs,
  }) => {
    const token = await signInAs('learner');
    await change(request, token, { action: 'no-skills' });
    await new LearnerPage(page).open('/');
    const cards = cardsOf(page);
    await expect(cards.first()).toContainText('Fire safety basics');
    for (const [width, height] of [
      [1366, 768],
      [1920, 1080],
      [900, 1000],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => rowsOf(cards), { message: `${width} px` }).toBe(2);
    }
    await expect(cards).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible();
  });

  test('keeps the place of two rows with few courses, and with none', async ({
    page,
    signInAs,
  }) => {
    await signInAs('package-learner');
    await new LearnerPage(page).open('/');
    const list = page.getByRole('list', { name: 'Your courses' });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await heightOf(list)).toBeGreaterThanOrEqual(TWO_ROWS_ON_A_PHONE);
    await signInAs('new-learner');
    await new LearnerPage(page).open('/');
    const none = page.getByRole('heading', { name: 'No courses yet' }).locator('../..');
    expect(await heightOf(none)).toBeGreaterThanOrEqual(TWO_ROWS_ON_A_PHONE);
  });

  test('turns to the courses that do not fit, and stays there when the window changes', async ({
    page,
    signInAs,
  }) => {
    await page.setViewportSize({ width: 738, height: 769 });
    await signInAs('busy-learner');
    await new LearnerPage(page).open('/');
    const cards = cardsOf(page);
    const next = page.getByRole('button', { name: 'Next', exact: true });
    const place = page.getByRole('status').filter({ hasText: /\d of \d/ });
    await expect(cards.last()).toBeInViewport({ ratio: 1 });

    await next.click();
    await expect(place).toHaveText(/^2 of \d+$/, { useInnerText: true });
    const seen = (await cards.first().getByRole('heading').textContent()) ?? '';
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(cards.filter({ has: page.getByRole('heading', { name: seen }) })).toHaveCount(1);
    await expectTouchTarget(next, 'Next');
    while ((await next.getAttribute('aria-disabled')) === 'false') {
      await next.click();
    }
    await expect(next).toBeFocused();
  });

  test('a card opens what is in the course by type, and Start opens the item', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await change(request, token, { action: 'no-skills' });
    await learner.open('/');
    await page.getByRole('link', { name: 'Upskill in Lifting safely' }).click();
    await expect(learner.heading('Lifting safely')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Courses' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'Coaches' }).click();
    await expect(page.getByText('No coaches here yet.')).toBeVisible();
    await page.getByRole('button', { name: 'Courses' }).click();
    await page.getByRole('link', { name: 'Start Lifting safely' }).click();
    await expect(page).toHaveURL(/\/courses\/[^/]+$/);
    await expect(learner.heading('Lifting safely')).toBeVisible();
  });
});
