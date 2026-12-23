import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { noMockApi } from '../../../helpers/mock-api';
import { COURSES } from '../../../mock-api/courses-data';
import { CoursesPage, COURSES_PATH } from '../../../pages/courses-page';

const DESK = { width: 1707, height: 830 };
const LOW = { width: 1366, height: 650 };
const LONG = 120_000;
const ITEMS = 10;
const MANY_STOPS = 40;
const ASSIGN = { name: 'Assign', exact: true };
// Scrolling stops on a whole pixel, which can leave a fraction of one hidden.
const WHOLE = 0.98;

test.skip(noMockApi, 'signs in through the mock API');
test.skip(({ isMobile }) => isMobile, 'is about computers, and sets its own sizes');

/** Everything a short course can show in its last step: a line about it and a category too. */
async function startShortCourse(courses: CoursesPage): Promise<void> {
  await courses.open(`${COURSES_PATH}/new`);
  await courses.field('Course name').fill('Price talk');
  await courses.field('Description').fill('What to say about our price.');
  await courses.button('+ New category').click();
  await courses.field('New category').fill('Sales');
  await courses.button('Add').click();
  await courses.button('Next: add content').click();
  await courses.addPage('https://learn.example.org/price-talk');
}

const hiddenBelow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

/** On screen without a scroll, and nothing lies over it. */
async function expectAtHand(page: Page, button: Locator): Promise<void> {
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(button).toBeInViewport({ ratio: WHOLE });
  await button.click({ trial: true });
}

/** Tabs from the top to the step's buttons. Nothing with the focus may lie under them. */
async function expectFocusInSight(page: Page, courses: CoursesPage): Promise<void> {
  await courses.main.getByRole('heading', { name: 'Curriculum' }).click();
  for (let stop = 0; stop < MANY_STOPS; stop += 1) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => {
      const bar = document.querySelector('[data-step-buttons]');
      const focused = document.activeElement;
      return {
        inBar: bar?.contains(focused) ?? false,
        room:
          (bar?.getBoundingClientRect().top ?? 0) - (focused?.getBoundingClientRect().bottom ?? 0),
      };
    });
    if (at.inBar) {
      expect(stop, 'stops before the buttons').toBeGreaterThan(0);
      return;
    }
    expect(at.room, 'room between the focus and the buttons').toBeGreaterThanOrEqual(0);
  }
  throw new Error('The buttons were never reached.');
}

test('the last step of a short course fits a laptop, new or saved as a draft', async ({
  page,
  signInAs,
}) => {
  const courses = new CoursesPage(page);
  const publish = courses.button('Publish course');
  await page.setViewportSize(DESK);
  await signInAs('admin');
  await startShortCourse(courses);
  await courses.toPreview('Price talk');
  await expect(courses.details.getByText('Sales')).toBeVisible();
  await test.step('before it is saved', async () => {
    expect(await hiddenBelow(page)).toBeLessThanOrEqual(0);
    await page.setViewportSize(LOW);
    await expectAtHand(page, publish);
    await expectFocusInSight(page, courses);
  });

  await test.step('as a saved draft', async () => {
    await page.setViewportSize(DESK);
    await courses.button('Save as draft').click();
    await courses.button('Next: preview').click();
    await expect(courses.heading('Preview and publish')).toBeAttached();
    await expect(page).toHaveURL(new RegExp(`${COURSES_PATH}/[^/]+/publish`));
    expect(await hiddenBelow(page)).toBeLessThanOrEqual(0);
    await page.setViewportSize(LOW);
    await expectAtHand(page, publish);
  });
});

test('Publish stays at hand below ten items on a low window', async ({ page, signInAs }) => {
  test.setTimeout(LONG);
  const courses = new CoursesPage(page);
  await page.setViewportSize(LOW);
  await signInAs('admin');
  await courses.startCourse('Price talk');
  for (let item = 1; item <= ITEMS; item += 1) {
    await courses.addPage(`https://learn.example.org/part-${item}`, 'Untitled', `Part ${item}`);
  }
  await courses.toPreview('Price talk');
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await hiddenBelow(page)).toBeGreaterThan(0);
  await expectAtHand(page, courses.button('Publish course'));
  await expectAtHand(page, courses.button('Back'));
  await expectFocusInSight(page, courses);
});

test("a course's own page shows who gets it without a scroll", async ({ page, signInAs }) => {
  const courses = new CoursesPage(page);
  await page.setViewportSize(DESK);
  await signInAs('admin');
  await courses.openCourse(COURSES.link);
  await expect(courses.assigned.getByText('Assigned to', { exact: true })).toBeInViewport({
    ratio: WHOLE,
  });
  await expectAtHand(page, courses.assigned.getByRole('button', ASSIGN));
});
