import { expect, test } from '../../../fixtures/learner';
import { expectNoA11yViolations } from '../../../helpers/a11y';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { expectTouchTarget } from '../../../helpers/targets';
import { COURSE_IDS } from '../../../mock-api/courses';
import { SKILL_IDS } from '../../../mock-api/profiles';
import { LearnerPage } from '../../../pages/learner-page';

const SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const PAGES = [
  '/',
  '/courses',
  `/courses/${COURSE_IDS.fire}`,
  `/skills/${SKILL_IDS.negotiation}`,
  '/analytics',
  '/settings',
  '/coach',
  '/no-such-page',
];

test.describe('the learner frame', () => {
  test('stays while pages change, marks the open one, and starts the reader at its content', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await learner.open('/');
    const menu = page.getByRole('navigation', { name: 'Main' });
    const item = (name: string) => menu.getByRole('link', { name });
    await expect(item('Home')).toHaveAttribute('aria-current', 'page');

    await item('Courses').click();
    await expect(learner.heading('My courses')).toBeVisible();
    await expect(item('Courses')).toHaveAttribute('aria-current', 'page');
    await expect(item('Home')).not.toHaveAttribute('aria-current');
    await expect(learner.main).toBeFocused();

    await learner.link('Continue Fire safety basics').click();
    await expect(learner.heading('Fire safety basics')).toBeVisible();
    await expect(item('Courses')).toHaveAttribute('aria-current', 'true');
    await expect(learner.main).toBeFocused();
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
  });

  test('a course opens at its top, and Back returns to the same place in the list', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await page.setViewportSize({ width: 390, height: 500 });
    await learner.open();
    const link = learner.courseList.getByRole('link').last();
    await link.scrollIntoViewIfNeeded();
    const scrolled = () => page.evaluate(() => window.scrollY);
    expect(await scrolled()).toBeGreaterThan(0);
    await link.click();
    await expect(page).toHaveURL(/\/courses\/./);
    await expect(learner.main.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(learner.main).toBeFocused();
    expect(await scrolled()).toBe(0);
    await page.goBack();
    await expect(learner.heading('My courses')).toBeVisible();
    await expect.poll(scrolled).toBeGreaterThan(0);
    await expect(link).toBeInViewport();
  });

  test('the account menu leads to the admin area, for people who have one', async ({
    page,
    signInAs,
  }) => {
    const learner = new LearnerPage(page);
    await signInAs('manager');
    await learner.open('/');
    const account = page.getByRole('banner').locator('summary');
    await expectTouchTarget(account, 'the account menu');
    await account.click();
    const admin = page.getByRole('link', { name: 'Admin area' });
    await expectTouchTarget(admin, 'Admin area');
    await expectNoA11yViolations(page);
    await admin.click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test('a learner is offered no admin area', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await learner.open('/');
    await page.getByRole('banner').locator('summary').click();
    await expect(page.getByRole('link', { name: 'Analytics', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Admin area' })).toHaveCount(0);
  });

  test('an unknown address says so inside the frame', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await learner.open('/no-such-page');
    await expect(learner.heading('This page does not exist')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await learner.link('Back to My courses').click();
    await expect(learner.heading('My courses')).toBeVisible();
  });

  for (const path of PAGES) {
    test(`${path} fits every screen, down to 320 wide`, async ({ page, signInAs }) => {
      const learner = new LearnerPage(page);
      await signInAs('learner');
      await learner.open(path);
      await expect(learner.main.getByRole('heading', { level: 1 })).toBeAttached();
      await expectNoA11yViolations(page);
      for (const size of SIZES) {
        await test.step(`${size.width} x ${size.height}`, async () => {
          await page.setViewportSize(size);
          await expectNoHorizontalOverflow(page);
          const items = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
          for (const link of await items.all()) {
            await expectTouchTarget(link, 'a menu item');
          }
        });
      }
    });
  }

  test('on a phone the focus never ends up behind the tab bar', async ({ page, signInAs }) => {
    const learner = new LearnerPage(page);
    await signInAs('learner');
    await page.setViewportSize({ width: 390, height: 600 });
    await learner.open();
    await expect(learner.courseList).toBeVisible();
    const bar = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
    for (const link of await learner.courseList.getByRole('link').all()) {
      await link.focus();
      const box = await link.boundingBox();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(bar?.y ?? 0);
    }
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });
});
