import { devices, expect, test, type Page } from '@playwright/test';
import { READING, enrol, expectCompleted } from './parts/courses';
import { haveImported, IMPORTED, importPeople } from './parts/imported';
import { adminAgain } from './parts/kept';
import { createSignIn } from './parts/keycloak';
import { assignPath, expectPathCompleted, finishPath, makePath } from './parts/paths';
import * as P from './parts/people';
import { bothSizes } from './parts/pictures';
import { publishVideo, replaceVideo, watchUploaded } from './parts/uploads';

const UPLOADED = 'Lifting a box';

let admin: Page;

// Once for all: every sign-in waits for the next one-time code.
test.beforeAll(async ({ browser }) => {
  admin = await adminAgain(browser);
});

// Runs last. One new person goes through the first three parts.
test('the admin imports people from a file, and the new one signs in', async ({ browser }) => {
  // An import makes no account: the organisation's own sign-in knows them, or someone adds it.
  await createSignIn(IMPORTED);
  await importPeople(admin);
  const person = await P.browserFor(browser, IMPORTED);
  await P.signIn(person, IMPORTED, '/courses');
  await expect(person.getByRole('heading', { level: 1, name: 'My courses' })).toBeVisible();
  await bothSizes(person, 'imported-person');
  expect(P.problems).toEqual([]);
});

test('the admin uploads a video of two parts, and it is watched until it counts', async ({
  browser,
}) => {
  await haveImported(admin);
  await publishVideo(admin, UPLOADED, 'upload.webm');
  await enrol(admin, UPLOADED, IMPORTED);
  const person = await P.browserFor(browser, IMPORTED);
  await P.signIn(person, IMPORTED, '/courses');
  await watchUploaded(person, UPLOADED);
  await bothSizes(person, 'uploaded-video-finished');
  await expectCompleted(admin, UPLOADED, IMPORTED);
  expect(P.problems).toEqual([]);
});

test('a learning path has a due date, and is done with its last course', async ({ browser }) => {
  await makePath(admin, [UPLOADED, READING]);
  await assignPath(admin, IMPORTED);
  const person = await P.browserFor(browser, IMPORTED);
  await P.signIn(person, IMPORTED, '/courses');
  await finishPath(person, READING);
  await expectPathCompleted(admin, IMPORTED);
  expect(P.problems).toEqual([]);
});

test('WebKit plays an MP4 that takes the place of the first video', async ({ playwright }) => {
  const { who, looks } = P.OTHER_BROWSERS[2];
  await replaceVideo(admin, UPLOADED, 'upload.mp4');
  await enrol(admin, UPLOADED, who);
  const own = await playwright.webkit.launch();
  const person = await P.browserFor(own, who, devices[looks]);
  await P.signIn(person, who, '/courses');
  await watchUploaded(person, UPLOADED);
  await bothSizes(person, 'mp4-finished-webkit');
  await own.close();
  await expectCompleted(admin, UPLOADED, who);
  expect(P.problems).toEqual([]);
});
