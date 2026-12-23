import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { CoursesPage } from '../../pages/courses-page';
import { bothSizes } from './pictures';

/** Analytics on real data: the day by day chart, and the same numbers as a file. */
export async function readAnalytics(page: Page, course: string): Promise<void> {
  const courses = new CoursesPage(page);
  await courses.open('/admin/analytics');
  await expect(courses.main.getByText('How learning is going, across every team.')).toBeVisible();
  await expect(courses.main.getByText('Learning activity').first()).toBeVisible();
  await expect(courses.course(course).first()).toBeVisible();
  await bothSizes(page, 'manager-analytics');

  const saved = page.waitForEvent('download');
  await courses.button('Export').click();
  const text = await readFile(await (await saved).path(), 'utf8');
  // Someone was enrolled and someone finished within the last month, on this same install.
  expect(text).toMatch(/"Last 30 days","All teams",[1-9]\d*,[1-9]\d*,/);
  expect(text).toMatch(new RegExp(`"Now, by course","${course}",[1-9]\\d*,[1-9]\\d*,`));
}
