import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Locator, type Page } from '@playwright/test';
import { CoursesPage } from '../../pages/courses-page';
import { ModulesPage } from '../../pages/modules-page';
import { PackageUploadPage } from '../../pages/package-upload-page';

export type Standard = 'scorm' | 'cmi5';
const PACKAGES = fileURLToPath(new URL('../packages', import.meta.url));

/** The zip an authoring tool would make: the same two-page lesson, reporting its own way. */
export function zipOf(standard: Standard): string {
  const zip = join(mkdtempSync(join(tmpdir(), 'package-')), `ladders-${standard}.zip`);
  const own = join(PACKAGES, standard);
  execFileSync('zip', ['-q', '-j', '-r', zip, join(PACKAGES, 'index.html'), own]);
  return zip;
}

export const uploadPackage = (page: Page, title: string, standard: Standard): Promise<void> =>
  uploadFile(page, title, zipOf(standard));

export async function uploadFile(page: Page, title: string, zip: string): Promise<void> {
  const courses = new CoursesPage(page);
  const upload = new PackageUploadPage(page, 'dialog');
  await courses.startCourse(title);
  await new ModulesPage(page).startPackage('Untitled');
  await upload.choose(zip);
  await expect(upload.done).toBeVisible({ timeout: 120_000 });
}

/** From the dialog that says the package is in the course. */
export async function publishUploaded(page: Page, title: string, kind: string): Promise<void> {
  const courses = new CoursesPage(page);
  await courses.dialogButton('Done').click();
  await courses.toPreview(title);
  await expect(courses.main.getByText(kind).first()).toBeVisible();
  await courses.button('Publish course').click();
  await expect(courses.heading('Your course is live')).toBeVisible();
}

/** Something in the lesson. SCORM's player puts one more frame around it than cmi5. */
export async function inLesson(
  page: Page,
  role: 'button' | 'heading',
  name: string,
): Promise<Locator> {
  let found: Locator | undefined;
  await expect(async () => {
    for (const frame of page.frames()) {
      const candidate = frame.getByRole(role, { name });
      if (await candidate.isVisible()) {
        found = candidate;
        return;
      }
    }
    throw new Error(`no frame shows ${name}`);
  }).toPass({ timeout: 60_000 });
  return found as Locator;
}
