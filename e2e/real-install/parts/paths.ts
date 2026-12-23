import { expect, type Page } from '@playwright/test';
import { LearnerPage } from '../../pages/learner-page';
import { PathsPage } from '../../pages/paths-page';
import { readPage } from './lessons';
import { nameOf, type Someone } from './people';
import { bothSizes } from './pictures';

const PATH = 'Your first weeks';
const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;
const DUE = new Date(Date.now() + TWO_WEEKS_MS);
/** The pages show dates in UTC: "6 Jan 2027" to the admin, "January 6" to the learner. */
const dayFor = (locale: string, parts: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(locale, { ...parts, day: 'numeric', timeZone: 'UTC' }).format(DUE);
const DUE_FOR_ADMIN = dayFor('en-GB', { month: 'short', year: 'numeric' });
const DUE_FOR_LEARNER = dayFor('en-US', { month: 'long' });

export async function makePath(page: Page, titles: readonly string[]): Promise<void> {
  const paths = new PathsPage(page);
  const { courses } = paths;
  await paths.open();
  await courses.button('New path').click();
  await courses.dialogField('Name').fill(PATH);
  await courses.dialogButton('Make path').click();
  await expect(courses.heading(PATH)).toBeVisible();
  await courses.button('Add courses').click();
  for (const title of titles) {
    await courses.dialog.getByRole('searchbox', { name: 'Search courses by title' }).fill(title);
    await courses.dialog.getByRole('checkbox', { name: title }).check();
  }
  await courses.dialogButton(`Add ${titles.length} courses`).click();
  await expect(courses.main.getByText(`${titles.length} courses added.`)).toBeVisible();
  await paths.expectCourses(titles);
}

/** To one person, to be done two weeks from now. The path is open. */
export async function assignPath(page: Page, who: Someone): Promise<void> {
  const paths = new PathsPage(page);
  const { courses } = paths;
  const { assigned, dialog } = courses;
  await assigned.getByRole('button', { name: 'Assign', exact: true }).click();
  await dialog.getByRole('radio', { name: 'One person', exact: true }).check();
  await dialog.getByRole('button', { name: /^Person/ }).click();
  await page.getByRole('combobox', { name: 'Find a person' }).fill(who.first);
  // The list opens unfiltered and still moves, so a click then can miss.
  await expect(page.getByRole('option').first()).toContainText(nameOf(who));
  await page.getByRole('option', { name: new RegExp(nameOf(who)) }).click();
  await dialog.getByRole('radio', { name: 'On a date', exact: true }).check();
  await dialog.getByLabel('Date', { exact: true }).fill(DUE.toISOString().slice(0, 10));
  await courses.dialogButton('Assign').click();
  await expect(paths.given(nameOf(who))).toContainText(`Person • Due ${DUE_FOR_ADMIN}`);
  await bothSizes(page, 'path-assigned');
}

/** One of its two courses was done before, and counts. The other one is a page to read. */
export async function finishPath(page: Page, left: string): Promise<void> {
  const learner = new LearnerPage(page);
  const path = learner.path(PATH);
  await learner.open();
  await expect(path).toContainText('1 of 2 done');
  await expect(path).toContainText(`Due ${DUE_FOR_LEARNER}`);
  await expect(path).not.toContainText('Overdue');
  await bothSizes(page, 'path-to-do');
  await path.getByRole('link', { name: left }).click();
  await expect(learner.heading(left)).toBeVisible();
  await readPage(page);
  await learner.open();
  await expect(path).toHaveCount(0);
  await learner.showFinished();
  await expect(path).toContainText('2 of 2 done');
  await bothSizes(page, 'path-finished');
}

export async function expectPathCompleted(page: Page, who: Someone): Promise<void> {
  const paths = new PathsPage(page);
  await page.reload();
  await expect(paths.learners).toContainText(nameOf(who));
  await expect(paths.learners).toContainText('Completed');
  await bothSizes(page, 'path-seen-by-admin');
}
