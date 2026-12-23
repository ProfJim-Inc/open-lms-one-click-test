import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/learner';
import { change } from '../../../helpers/learning';
import { turnMcpOff } from '../../../helpers/mock-api';
import { LearnerPage } from '../../../pages/learner-page';

/** The veil of the room that lifts off a page once its loading shapes are gone. */
const veilOf = (page: Page) =>
  new LearnerPage(page).main.evaluate((main) => {
    const { animationName, opacity, pointerEvents } = getComputedStyle(main, '::after');
    return { lifts: animationName !== 'none', opacity, pointerEvents };
  });

/** Nothing in the page moves or fades any more, so what starts from here on is new. */
const isStill = (main: Element): boolean =>
  main.getAnimations({ subtree: true }).every(({ playState }) => playState === 'finished');

const SHAPES_OF_A_CARD = 3;
/** Slow enough that every page is seen while it loads. */
const SLOW = { action: 'slow-answers', count: 300 } as const;

/** Goes to another page by the menu; returns how many shapes the page had while it loaded. */
async function shapesOnTheWayTo(page: Page, name: string): Promise<number> {
  const { main } = new LearnerPage(page);
  const loading = main.locator('[aria-busy="true"]');
  await expect(loading).toHaveCount(0);
  // Watching has to start before the click: a loading screen can be gone within 300 ms.
  const seen = await main.evaluateHandle((root) => {
    const shapes: number[] = [];
    new MutationObserver(() => {
      shapes.push(root.querySelectorAll('[aria-busy="true"] [data-maker-skeleton]').length);
    }).observe(root, { childList: true, subtree: true });
    return shapes;
  });
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
  await expect.poll(() => seen.evaluate((shapes) => Math.max(0, ...shapes))).toBeGreaterThan(0);
  await expect(loading).toHaveCount(0);
  return seen.evaluate((shapes) => Math.max(...shapes));
}

test.describe('changing pages', () => {
  test('a page comes in softly, and nothing is left over it', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await learner.open();
    await expect(learner.heading('My courses')).toBeVisible();
    await expect
      .poll(() => veilOf(page))
      .toEqual({ lifts: true, opacity: '0', pointerEvents: 'none' });
  });

  test('it does not come in again when the list is filtered', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await learner.open();
    await expect(learner.heading('My courses')).toBeVisible();
    await expect.poll(() => learner.main.evaluate(isStill)).toBe(true);
    const started = await learner.main.evaluateHandle((main) => {
      const veils: string[] = [];
      main.addEventListener('animationstart', (event) => {
        veils.push((event as AnimationEvent).pseudoElement);
      });
      return veils;
    });
    await learner.showFinished();
    await expect(learner.row('Welcome and induction')).toBeVisible();
    expect(await started.evaluate((veils) => veils.includes('::after'))).toBe(false);
  });

  test('with reduced motion it is simply there', async ({ page, signInAs }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await learner.open();
    await expect(learner.heading('My courses')).toBeVisible();
    expect(await veilOf(page)).toMatchObject({ lifts: false, opacity: '0' });
  });

  test('a page known to be empty loads as the small card it is', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('new-learner');
    await turnMcpOff(request, token);
    await change(request, token, { action: 'no-connectors' });
    await change(request, token, SLOW);
    await learner.open('/');
    await expect(learner.main.getByRole('heading', { name: 'No courses yet' })).toBeVisible();
    expect(await shapesOnTheWayTo(page, 'Courses')).toBe(SHAPES_OF_A_CARD);
    await test.step('nobody knows yet about the settings on the first visit', async () => {
      expect(await shapesOnTheWayTo(page, 'Settings')).toBeGreaterThan(SHAPES_OF_A_CARD);
      await expect(learner.main).toContainText('Your admin has not turned on any connectors yet.');
    });
    await test.step('Home keeps its shape, for the coach stands beside the card', async () => {
      expect(await shapesOnTheWayTo(page, 'Home')).toBeGreaterThan(SHAPES_OF_A_CARD);
    });
    expect(await shapesOnTheWayTo(page, 'Settings')).toBe(SHAPES_OF_A_CARD);
  });

  test('a page with courses loads in its full shape', async ({ page, request, signInAs }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await change(request, token, { action: 'no-skills' });
    await change(request, token, SLOW);
    await learner.open('/');
    await expect(page.getByRole('list', { name: 'Your courses' })).toBeVisible();
    expect(await shapesOnTheWayTo(page, 'Courses')).toBeGreaterThan(SHAPES_OF_A_CARD);
    expect(await shapesOnTheWayTo(page, 'Home')).toBeGreaterThan(SHAPES_OF_A_CARD);
  });
});
