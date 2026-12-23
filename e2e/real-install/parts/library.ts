import { expect, type Page } from '@playwright/test';
import { LearnerModulesPage } from '../../pages/learner-modules-page';
import { LibraryPage } from '../../pages/library-page';
import { ModulesPage } from '../../pages/modules-page';
import { SITE, toPreview } from './courses';
import { openFromMyCourses } from './lessons';
import { bothSizes } from './pictures';

export const FROM_LIBRARY = 'Made from the library';
const GUIDE = 'The price guide';
const TOUR = 'The tour';
const COUNTS_WITHIN = { timeout: 60_000 };

/** A page and a video, for any course. */
export async function fillLibrary(page: Page): Promise<void> {
  const library = new LibraryPage(page);
  await library.open();
  await library.button('Add to library').click();
  await library.field('Link').fill(`${SITE}/price-talk.html`);
  await library.field('Title').fill(GUIDE);
  await library.dialogButton('Add to library').click();
  await expect(library.cards.first()).toContainText(GUIDE);
  await library.button('Add to library').click();
  await library.dialogButton('Video').click();
  await library.field('Link').fill(`${SITE}/tour.webm`);
  await library.field('Minutes').fill('0');
  await library.field('Seconds').fill('20');
  await library.field('Title').fill(TOUR);
  await library.dialogButton('Add to library').click();
  await expect(library.cards.first()).toContainText(TOUR);
  await bothSizes(page, 'library');
}

/** Both are picked, and published without anything typed about them again. */
export async function courseFromLibrary(page: Page): Promise<void> {
  const modules = new ModulesPage(page);
  const { courses } = modules;
  await courses.startCourse(FROM_LIBRARY);
  await modules.addFromLibrary(GUIDE);
  await modules.addFromLibrary(TOUR);
  await modules.expectOutline([['Untitled', GUIDE, TOUR]]);
  await bothSizes(page, 'course-from-library');
  await toPreview(page);
  await courses.button('Publish course').click();
  await expect(courses.heading('Your course is live')).toBeVisible();
}

export async function finishFromLibrary(page: Page): Promise<void> {
  const learner = new LearnerModulesPage(page);
  await openFromMyCourses(page, FROM_LIBRARY);
  await expect(learner.details).toContainText('0 of 2 done');
  await learner.details.getByRole('link', { name: /^(Start|Continue)/ }).click();
  await expect(learner.heading(GUIDE)).toBeVisible();
  const opening = page.context().waitForEvent('page');
  await learner.button(/^Open the page/).click();
  const tab = await opening;
  await expect(tab.getByRole('heading', { name: 'Price talk, the reading' })).toBeVisible();
  await tab.close();
  await learner.button('I have finished').click();
  await expect(learner.itemCompleted).toBeVisible(COUNTS_WITHIN);
  await learner.next.click();
  await learner.button('Start the video').click();
  await learner.main
    .locator('video')
    .evaluate((v: HTMLVideoElement) => (v.paused ? v.play() : undefined));
  // The last item: the page says it of the whole course.
  await expect(learner.outline).toContainText('2 of 2 done', COUNTS_WITHIN);
  await expect(learner.completed).toBeVisible();
  await page.reload();
  await expect(learner.outline).toContainText('2 of 2 done');
  await bothSizes(page, 'course-from-library-finished');
}
