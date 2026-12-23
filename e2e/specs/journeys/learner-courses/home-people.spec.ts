import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/learner';
import { atEverySize } from '../../../helpers/every-size';
import { change } from '../../../helpers/learning';
import { expectTouchTarget } from '../../../helpers/targets';
import { LearnerPage } from '../../../pages/learner-page';

const cards = (page: Page) =>
  page.getByRole('list', { name: 'Your courses' }).getByRole('listitem');

test.describe('the home of a learner with no skills, for each kind of learner', () => {
  test('one new course: its card leads to it', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('starting-learner');
    await learner.open('/');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).getByRole('img', { name: 'Not started', exact: true })).toBeVisible();
    await atEverySize(page, () => expect(learner.link('Upskill in Lifting safely')).toBeVisible());
    await page.setViewportSize({ width: 360, height: 800 });
    await expectTouchTarget(learner.link('Upskill in Lifting safely'), 'Upskill');
  });

  test('by keyboard: from the card to the course', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('starting-learner');
    await learner.open('/');
    const upskill = learner.link('Upskill in Lifting safely');
    // Until the card takes the placeholder's place it cannot take the focus.
    await expect(upskill).toBeVisible();
    await learner.main.focus();
    // A coach, where there is one, comes before the cards.
    await expect(async () => {
      await page.keyboard.press('Tab');
      await expect(upskill).toBeFocused({ timeout: 100 });
    }).toPass({ timeout: 5000 });
    await page.keyboard.press('Enter');
    await expect(learner.heading('Lifting safely')).toBeVisible();
    await expect(learner.main).toBeFocused();
  });

  test('every course finished: all of them at 100%', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('finished-learner');
    await learner.open('/');
    await expect(cards(page)).toHaveCount(2);
    await atEverySize(page, async () => {
      await expect(cards(page).filter({ hasText: '100%' })).toHaveCount(2);
    });
    await expect(cards(page).getByRole('img', { name: 'Completed' })).toHaveCount(2);
  });

  test('no course at all: it says what will show here', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('new-learner');
    await learner.open('/');
    await atEverySize(page, () => expect(learner.main).toContainText('No courses yet'));
    await expect(cards(page)).toHaveCount(0);
  });

  test('a course made of modules: how far it is, and its items on the next page', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    await signInAs('modules-learner');
    await learner.open('/');
    const card = cards(page).filter({ hasText: 'Sales onboarding' });
    await expect(card).toContainText('16%');
    await atEverySize(page, () => expect(card).toBeVisible());
    await learner.link('Upskill in Sales onboarding').click();
    await expect(learner.heading('Sales onboarding')).toBeVisible();
    await learner.link('Start Why price objections happen').click();
    await expect(learner.heading('Why price objections happen')).toBeVisible();
  });

  test('courses that do not load leave the home open, and can be tried again', async ({
    page,
    request,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const token = await signInAs('starting-learner');
    await change(request, token, { action: 'fail-lists', count: 1 });
    await learner.open('/');
    await expect(learner.heading('Home')).toBeAttached();
    await atEverySize(page, () =>
      expect(learner.main).toContainText('Your courses could not load.'),
    );
    await learner.button('Try again').click();
    await expect(learner.link('Upskill in Lifting safely')).toBeVisible();
  });
});
