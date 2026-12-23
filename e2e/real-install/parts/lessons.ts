import { expect, type Locator, type Page, type Request } from '@playwright/test';
import { inLesson } from './packages';
import { playing } from './pictures';

export const SCORM = 'Ladders, SCORM';
export const CMI5 = 'Ladders, cmi5';

/** One course on My courses: the active one at the top, or a line of the list. */
export const courseOn = (page: Page, title: string): Locator =>
  page.locator('[data-course]').filter({ hasText: title });

export async function openFromMyCourses(page: Page, title: string): Promise<void> {
  await page.goto('/courses');
  await expect(courseOn(page, title)).toBeVisible();
  await courseOn(page, title).getByRole('link').first().click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

/** Away with the lesson still open, as people do. */
export async function leaveByMenu(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Courses' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'My courses' })).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
}

export async function readHalf(page: Page, title: string, name: string): Promise<void> {
  await openFromMyCourses(page, title);
  await page.getByRole('button', { name: 'Start the course' }).click();
  await (await inLesson(page, 'button', 'Read on')).click();
  await inLesson(page, 'heading', 'Page 2 of 2');
  // Long enough for the lesson to be drawn, and for some time to be spent in it.
  await page.waitForTimeout(3000);
  await playing(page, `${name}-playing`);
}

export async function carryOnAndFinish(page: Page, title: string): Promise<void> {
  await openFromMyCourses(page, title);
  await page.getByRole('button', { name: 'Continue the course' }).click();
  await inLesson(page, 'heading', 'Page 2 of 2');
  const last = await inLesson(page, 'button', 'Finish the lesson');
  await finishBy(page, () => last.click());
}

/**
 * Does what changes how far the learner is, and waits until the page is up to date: it then asks
 * the server for itself again. A reload before the answer and that request cut each other off.
 */
export async function upToDateAfter(page: Page, act: () => Promise<unknown>): Promise<void> {
  const isForItself = (request: Request): boolean => {
    const { rsc, 'next-router-prefetch': early } = request.headers();
    const { pathname } = new URL(request.url());
    return rsc === '1' && early === undefined && pathname === new URL(page.url()).pathname;
  };
  const asked = page.waitForRequest(isForItself, { timeout: 60_000 });
  const [request] = await Promise.all([asked, act()]);
  await (await request.response())?.finished();
}

/** Takes the last step, then looks at the page as it is, and once more from the server. */
export async function finishBy(page: Page, lastStep: () => Promise<void>): Promise<void> {
  await upToDateAfter(page, lastStep);
  await expect(page.getByText('Course completed')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Course completed')).toBeVisible();
}

/** Reads the page the course opens in a tab of its own, and says so. */
export async function readPage(page: Page): Promise<void> {
  const opening = page.context().waitForEvent('page');
  await page.getByRole('button', { name: /^Open the page/ }).click();
  const tab = await opening;
  await expect(tab.getByRole('heading', { name: 'Price talk, the reading' })).toBeVisible();
  await tab.close();
  await finishBy(page, () => page.getByRole('button', { name: 'I have finished' }).click());
}
