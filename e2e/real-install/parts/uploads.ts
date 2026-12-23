import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { LearnerPage } from '../../pages/learner-page';
import { VideoUploadPage } from '../../pages/video-upload-page';
import { openCourse, SITE } from './courses';
import { openFromMyCourses } from './lessons';
import { bothSizes } from './pictures';

const WITHIN = { timeout: 60_000 };

/** A video the workflow made, as a file on the author's own disk. */
async function videoFile(name: string): Promise<string> {
  const answer = await fetch(`${SITE}/${name}`);
  expect(answer.ok, `${name}: ${answer.status}`).toBe(true);
  const path = join(await mkdtemp(join(tmpdir(), 'video-')), name);
  await writeFile(path, Buffer.from(await answer.arrayBuffer()));
  return path;
}

/** On the upload page, until the course names its new file. */
async function send(page: Page, title: string, name: string): Promise<void> {
  const upload = new VideoUploadPage(page);
  const { courses } = upload;
  await upload.choose(await videoFile(name));
  await expect(upload.done).toBeVisible(WITHIN);
  await courses.link('Go to the course').click();
  await expect(courses.heading(title)).toBeVisible();
  await expect(courses.main.getByText(name)).toBeVisible();
}

export async function publishVideo(page: Page, title: string, name: string): Promise<void> {
  const upload = new VideoUploadPage(page);
  const { courses } = upload;
  await upload.startWith(title);
  await send(page, title, name);
  await bothSizes(page, 'video-uploaded');
  await courses.publishDraft();
  await expect(courses.heading('Your course is live')).toBeVisible();
}

export async function replaceVideo(page: Page, title: string, name: string): Promise<void> {
  await openCourse(page, title);
  await new VideoUploadPage(page).courses.link('Replace the video').click();
  await send(page, title, name);
}

/** Plays it to the end, from this LMS and not from the site the file came from. */
export async function watchUploaded(page: Page, title: string): Promise<void> {
  const learner = new LearnerPage(page);
  await openFromMyCourses(page, title);
  await learner.button('Start the video').click();
  await expect(learner.video).toHaveAttribute('src', /^\/learner-api\/media\/videos\//);
  await learner.video.evaluate((v: HTMLVideoElement) => (v.paused ? v.play() : undefined));
  await expect(learner.completed).toBeVisible(WITHIN);
}
