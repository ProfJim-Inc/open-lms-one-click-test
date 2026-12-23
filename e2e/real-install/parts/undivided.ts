import { expect, type Page } from '@playwright/test';
import { CoursesPage } from '../../pages/courses-page';
import { PackageUploadPage } from '../../pages/package-upload-page';
import { openCourse, SITE } from './courses';
import { ask, modulesOf } from './kept';
import { zipOf } from './packages';
import { bothSizes } from './pictures';

export const OLD_PAGE = 'An older page course';
export const OLD_SCORM = 'An older SCORM course';

async function publish(page: Page, title: string): Promise<void> {
  const courses = new CoursesPage(page);
  await openCourse(page, title);
  await courses.publishDraft();
  await expect(courses.heading('Your course is live')).toBeVisible();
}

/** Stored as every course was before modules: the content is the course's own. */
export async function makeOldPage(page: Page): Promise<string> {
  const { id } = await ask<{ id: string }>(page, 'POST', '/courses', {
    title: OLD_PAGE,
    content: { kind: 'link', url: `${SITE}/price-talk.html` },
  });
  await publish(page, OLD_PAGE);
  return id;
}

export async function makeOldScorm(page: Page): Promise<string> {
  const { id } = await ask<{ id: string }>(page, 'POST', '/courses', { title: OLD_SCORM });
  const upload = new PackageUploadPage(page);
  await upload.open(id);
  await upload.choose(zipOf('scorm'));
  await expect(upload.done).toBeVisible({ timeout: 120_000 });
  await publish(page, OLD_SCORM);
  return id;
}

/** One module and one item, both with the course's own id: nothing was divided. */
export async function expectUndivided(page: Page, id: string, canChange: boolean): Promise<void> {
  const course = await ask<Record<string, unknown>>(page, 'GET', `/courses/${id}`);
  expect(course.content).not.toBeNull();
  expect(course.moduleCounts).toBeUndefined();
  const found = await modulesOf(page, id);
  expect(found.canChange).toBe(canChange);
  expect(found.modules.map((module) => module.id)).toEqual([id]);
  expect(found.modules.flatMap(({ items }) => items.map((item) => item.id))).toEqual([id]);
}

/** Once someone is in it, it keeps its one part, and the page says why. */
export async function expectFixed(page: Page, id: string): Promise<void> {
  await expectUndivided(page, id, false);
  const courses = new CoursesPage(page);
  await courses.open(`/admin/courses/${id}/content`);
  await expect(courses.main.getByText('This course stays in one part')).toBeVisible();
  await bothSizes(page, 'undivided-stays');
}
