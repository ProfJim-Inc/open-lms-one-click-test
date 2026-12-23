import { expect, type Page } from '@playwright/test';
import { CoursesPage } from '../../pages/courses-page';
import { nameOf, type Someone } from './people';

/** Another site on this machine, started by the workflow. */
export const SITE = 'http://localhost:5005';
/** The first course of the install, a page to read. */
export const READING = 'Price talk';

/** A person looks at the preview first. The page ignores a second press within 0.4 seconds. */
export async function toPreview(page: Page): Promise<void> {
  const courses = new CoursesPage(page);
  await courses.button('Next: preview').click();
  await expect(courses.heading('Preview and publish')).toBeVisible();
  await page.waitForTimeout(1000);
}

export async function fillPageCourse(page: Page, title: string): Promise<void> {
  const courses = new CoursesPage(page);
  await courses.startCourse(title);
  await courses.addPage(`${SITE}/price-talk.html`);
  await toPreview(page);
}

export async function openCourse(page: Page, title: string): Promise<void> {
  const courses = new CoursesPage(page);
  await courses.open();
  await courses.course(title).first().click();
  await expect(courses.heading(title)).toBeVisible();
}

export async function enrol(page: Page, title: string, who: Someone): Promise<void> {
  const courses = new CoursesPage(page);
  await openCourse(page, title);
  await courses.button('Enrol people').first().click();
  await courses.dialog.getByRole('searchbox').fill(who.first);
  await courses.person(nameOf(who)).check();
  await courses.dialogButton('Enrol 1 person').click();
  await expect(courses.dialog.getByText('1 person enrolled.')).toBeVisible();
  await courses.dialogButton('Done').click();
  await expect(courses.learners.getByText(nameOf(who))).toBeVisible();
}

export async function expectCompleted(page: Page, title: string, who: Someone): Promise<void> {
  const courses = new CoursesPage(page);
  await openCourse(page, title);
  const row = courses.learners.getByRole('row').filter({ hasText: nameOf(who) });
  await expect(row).toContainText('Completed');
}
