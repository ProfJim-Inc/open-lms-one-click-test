import type { Response } from '@playwright/test';
import { expect, test } from '../../../fixtures/learner';
import { atEverySize } from '../../../helpers/every-size';
import { change } from '../../../helpers/learning';
import { COURSE_IDS } from '../../../mock-api/courses';
import { SKILL_IDS } from '../../../mock-api/profiles';
import { LearnerPage } from '../../../pages/learner-page';

// The error page asks for itself again once; leaving before the answer cancels that request.
const REFRESH_LEFT = /^request failed: \S+_rsc=\S+ \(net::ERR_ABORTED\)$/;
const asksAgainFor = (path: string) => (response: Response) => {
  const { pathname, searchParams } = new URL(response.url());
  return pathname === path && searchParams.has('_rsc');
};

test.describe("the learner's own progress", () => {
  test('adds up their courses, counts one they finish, and shows each skill as it is', async ({
    page,
    context,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    const figure = (label: string) => learner.main.locator(`dt:text-is("${label}") + dd`);
    await signInAs('learner');

    await test.step('all courses', async () => {
      await learner.open('/analytics');
      await expect(figure('Finished')).toHaveText('3');
      await expect(figure('In progress')).toHaveText('1');
      await expect(figure('Not started')).toHaveText('6');
      await expect(figure('Time spent')).toHaveText('<1min');
      await expect(learner.main.getByRole('listitem').filter({ hasText: '33%' })).toContainText(
        'Fire safety basics',
      );
    });
    await test.step('a course they finish now is counted, and comes first', async () => {
      await learner.openCourse(COURSE_IDS.conduct);
      // Completing it refreshes the page. Leaving before that is in would cancel it.
      const refreshed = page.waitForResponse(/[?&]_rsc=/);
      const open = learner.button(/^Open the page/);
      await Promise.all([context.waitForEvent('page'), open.click()]);
      await expect(learner.completed).toBeVisible();
      await (await refreshed).finished();
      await learner.open('/analytics');
      await expect(figure('Finished')).toHaveText('4');
      await expect(figure('Not started')).toHaveText('5');
      const recent = learner.main.locator('section').filter({ hasText: 'Recent courses' });
      await expect(recent.getByRole('listitem').first()).toContainText(/Code of conduct.*Done/);
    });
    await test.step('a skill has its level and target, and no invented score', async () => {
      await learner.open(`/analytics?skill=${SKILL_IDS.negotiation}`);
      await expect(figure('Your level')).toHaveText('2/5');
      await expect(figure('Target for your role')).toHaveText('4/5');
      await expect(figure('Levels to go')).toHaveText('2');
      await expect(learner.message('No scores yet')).toBeVisible();
      await learner.button('Objection handling').click();
      await expect(page.getByRole('img', { name: 'Not measured yet' })).toBeVisible();
    });
    await test.step('Home has every skill, and Upskill opens it', async () => {
      await learner.open('/');
      const cards = learner.main.getByRole('list', { name: 'Your skills' }).getByRole('listitem');
      await expect(cards).toHaveCount(4);
      const card = cards.filter({ hasText: 'Negotiation' });
      await expect(card).toContainText('2/5');
      await expect(card.getByRole('img', { name: 'Needs work' })).toBeVisible();
      await card.getByRole('link', { name: 'Upskill in Negotiation' }).click();
      await expect(learner.heading('Negotiation')).toBeVisible();
      await expect(learner.main).toContainText('Level 2 of 5 · Target 4');
      await expect(learner.main).toContainText('No courses here yet.');
    });
  });
  test('says so for someone with no courses and no skills', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('new-learner');
    await learner.open('/');
    await expect(learner.main).toContainText('No courses yet');
    await learner.open('/analytics');
    await expect(learner.message('No courses yet')).toBeVisible();
    await expect(learner.main.getByRole('button')).toHaveCount(0);
    await learner.open(`/skills/${SKILL_IDS.negotiation}`);
    await expect(learner.heading('This page does not exist')).toBeVisible();
  });

  test('shows no figures while the server fails, and all of them on "Try again"', async ({
    pageExpecting,
    request,
    signInAs,
  }) => {
    const page = await pageExpecting([REFRESH_LEFT]);
    const learner = new LearnerPage(page);
    const token = await signInAs('learner');
    await change(request, token, { action: 'fail-profiles', count: 100 });
    for (const path of ['/', '/analytics', `/skills/${SKILL_IDS.negotiation}`]) {
      const askedAgain = page.waitForResponse(asksAgainFor(path));
      await learner.open(path);
      await expect(learner.message('Something went wrong')).toBeVisible();
      await expect(learner.main.getByRole('definition')).toHaveCount(0);
      // Or it could find the server well again, and take the button away before the press.
      await (await askedAgain).finished();
    }
    await change(request, token, { action: 'fail-profiles', count: 0 });
    await learner.button('Try again').click();
    await expect(learner.heading('Negotiation')).toBeVisible();
  });

  for (const path of ['/analytics', `/analytics?skill=${SKILL_IDS.negotiation}`]) {
    test(`${path} fits every screen`, async ({ page, signInAs, isMobile }) => {
      test.skip(isMobile, 'the desktop run covers every size');
      const learner = new LearnerPage(page);
      await signInAs('learner');
      await learner.open(path);
      await atEverySize(page, () => expect(learner.heading('Analytics')).toBeVisible());
    });
  }
});
