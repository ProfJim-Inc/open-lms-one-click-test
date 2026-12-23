import { expect, test } from '../../../fixtures/learner';
import { noMockApi } from '../../../helpers/mock-api';
import { expectSound } from '../../../helpers/sound';
import { controlUploads, partsSeen } from '../../../helpers/uploads-api';
import { aFile, PARTS } from '../../../helpers/video-files';
import { COURSES } from '../../../mock-api/courses-data';
import { VideoUploadPage } from '../../../pages/video-upload-page';

const EVERY_PART = Array.from({ length: PARTS }, (_unused, index) => index + 1);
const NO_CONNECTION = 'No connection. It carries on by itself when the connection is back.';
const UPLOADS = String.raw`/admin-api/\S*video-uploads`;
const answered = (status: number): RegExp[] => [
  new RegExp(`HTTP ${status}: .*${UPLOADS}`),
  new RegExp(`status of ${status}`),
];
// Stopping an upload takes back the parts on their way.
const STOPPED = new RegExp(String.raw`request failed: .*${UPLOADS}\S* \(net::ERR_ABORTED\)`);

const numbers = (seen: { part: number }[]): number[] =>
  seen.map(({ part }) => part).sort((a, b) => a - b);

test.skip(noMockApi, 'signs in through the mock API');

test('a connection lost halfway is waited out, and the upload carries on by itself', async ({
  context,
  pageExpecting,
  request,
  signInAs,
}, testInfo) => {
  const page = await pageExpecting([/ERR_INTERNET_DISCONNECTED/, /request failed: /]);
  const upload = new VideoUploadPage(page);
  const token = await signInAs('author');
  await controlUploads(request, token, { op: 'hold', after: 3 });
  await upload.open(COURSES.draft);
  await upload.choose(await aFile(testInfo, 'renewal.mp4'));
  await expect.poll(async () => (await partsSeen(request, token)).length).toBe(3);

  await context.setOffline(true);
  await controlUploads(request, token, { op: 'hold', after: null });
  await expect(upload.text(NO_CONNECTION)).toBeVisible();
  await expect(upload.bar).toBeVisible();
  await expectSound(page);

  await context.setOffline(false);
  await expect(upload.done).toBeVisible();
  expect([...new Set(numbers(await partsSeen(request, token)))]).toEqual(EVERY_PART);
});

test('an LMS that cannot store files for a while is waited out too', async ({
  pageExpecting,
  request,
  signInAs,
}, testInfo) => {
  const page = await pageExpecting(answered(503));
  const upload = new VideoUploadPage(page);
  const token = await signInAs('author');
  await controlUploads(request, token, { op: 'hold', after: 3 });
  await upload.open(COURSES.draft);
  await upload.choose(await aFile(testInfo, 'renewal.mp4'));
  await expect(upload.bar).toBeVisible();
  await controlUploads(request, token, { op: 'fail', mode: 'storage' });
  await controlUploads(request, token, { op: 'hold', after: null });
  await expect(upload.text(/Its storage may be full.* It keeps trying by itself\./)).toBeVisible();
  await controlUploads(request, token, { op: 'fail', mode: null });
  await expect(upload.done).toBeVisible({ timeout: 20_000 });
});

test('a tab closed halfway: the same file carries on, and only the rest is sent', async ({
  context,
  pageExpecting,
  request,
  signInAs,
}, testInfo) => {
  const token = await signInAs('author');
  const file = await aFile(testInfo, 'renewal.mp4');
  await controlUploads(request, token, { op: 'hold', after: 4 });

  await test.step('the tab is closed with parts on their way', async () => {
    const page = await pageExpecting([STOPPED]);
    const upload = new VideoUploadPage(page);
    await upload.open(COURSES.draft);
    await upload.choose(file);
    await expect.poll(async () => (await partsSeen(request, token)).length).toBe(4);
    await page.close();
  });

  await test.step('the page lists what was not finished', async () => {
    const page = await context.newPage();
    const upload = new VideoUploadPage(page);
    await upload.open(COURSES.draft);
    await expect(upload.openUploads.getByText('renewal.mp4')).toBeVisible();
    await expect(upload.openUploads.getByText(/40% sent/)).toBeVisible();
    await expectSound(page);
    // The parts that were on their way ended with the tab, on the web server too.
    await page.waitForTimeout(500);
    await controlUploads(request, token, { op: 'hold', after: null });
    await page.waitForTimeout(500);
    expect(await partsSeen(request, token)).toHaveLength(4);
    await upload.choose(file);
    await expect(upload.done).toBeVisible();
  });
  expect(numbers(await partsSeen(request, token))).toEqual(EVERY_PART);
});

test('a file that is no video, or too big, is refused with what to do instead', async ({
  pageExpecting,
  request,
  signInAs,
}, testInfo) => {
  const page = await pageExpecting([...answered(413), ...answered(422)]);
  const upload = new VideoUploadPage(page);
  const token = await signInAs('author');
  await upload.open(COURSES.draft);
  const refused = async (words: RegExp) => {
    await expect(upload.text(words)).toBeVisible();
    await expect(upload.button('Choose a file')).toBeVisible();
  };

  await test.step('before anything is sent, from its first bytes', async () => {
    await upload.choose(await aFile(testInfo, 'notes.mp4', 'text'));
    await refused(/This is not an MP4 or WebM video/);
    await upload.choose(await aFile(testInfo, 'phone.mov', 'mov'));
    await refused(/This is a QuickTime video/);
    await expectSound(page);
  });
  await test.step('by the limit of this LMS, before any part is sent', async () => {
    await controlUploads(request, token, { op: 'limit', bytes: 1000 });
    await upload.choose(await aFile(testInfo, 'long.mp4'));
    await refused(/over the size this LMS takes/);
    expect(await partsSeen(request, token)).toEqual([]);
  });
  await test.step('by the check at the end', async () => {
    await controlUploads(request, token, { op: 'limit', bytes: 10_000_000 });
    await controlUploads(request, token, { op: 'unreadable' });
    await upload.choose(await aFile(testInfo, 'broken.mp4'));
    await refused(/it cannot be played here/);
    await expect(upload.openUploads).toHaveCount(0);
  });
});

test('two tabs do not send the same file, and two files can be sent side by side', async ({
  context,
  page,
  request,
  signInAs,
}, testInfo) => {
  const token = await signInAs('author');
  const file = await aFile(testInfo, 'renewal.mp4');
  await controlUploads(request, token, { op: 'hold', after: 3 });
  const first = new VideoUploadPage(page);
  await first.open(COURSES.draft);
  await first.choose(file);
  await expect(first.bar).toBeVisible();

  const second = new VideoUploadPage(await context.newPage());
  await second.open(COURSES.draft);
  await second.choose(file);
  await expect(second.text(/being sent in another tab/)).toBeVisible();
  await second.choose(await aFile(testInfo, 'renewal, shorter.mp4'));
  await expect(second.bar).toBeVisible();

  await controlUploads(request, token, { op: 'hold', after: null });
  await expect(first.done).toBeVisible();
  await expect(second.done).toBeVisible();
  expect(await partsSeen(request, token)).toHaveLength(2 * PARTS);
});

test('leaving asks first, and the upload can be paused, carried on and cancelled', async ({
  pageExpecting,
  request,
  signInAs,
}, testInfo) => {
  const page = await pageExpecting([STOPPED]);
  const upload = new VideoUploadPage(page);
  const token = await signInAs('author');
  const file = await aFile(testInfo, 'renewal.mp4');
  await controlUploads(request, token, { op: 'hold', after: 3 });
  await upload.courses.openCourse(COURSES.draft);
  await upload.courses.link('Replace the video').click();
  await upload.choose(file);
  await expect(upload.bar).toBeVisible();

  await test.step('pause and carry on', async () => {
    await upload.button('Pause').click();
    await expect(upload.text(/^Paused\./)).toBeVisible();
    await upload.button('Carry on').click();
    await expect(upload.button('Pause')).toBeVisible();
  });
  await test.step("the browser's Back asks before it leaves", async () => {
    await page.evaluate(() => window.history.back());
    await expect(upload.question).toContainText('Leave while the video is being sent?');
    await upload.question.getByRole('button', { name: 'Stay here' }).click();
    await expect(upload.bar).toBeVisible();
  });
  await test.step('a link asks, and staying keeps sending', async () => {
    await upload.courses.link('Courses').click();
    await expect(upload.question).toContainText('Leave while the video is being sent?');
    await expectSound(page);
    await upload.question.getByRole('button', { name: 'Stay here' }).click();
    await expect(upload.bar).toBeVisible();
    await expect(upload.question).toHaveCount(0);
  });
  await test.step('leaving keeps what was sent for later', async () => {
    await upload.courses.link('Courses').click();
    await upload.question.getByRole('button', { name: 'Leave', exact: true }).click();
    await expect(upload.courses.heading('Your courses')).toBeVisible();
    await upload.open(COURSES.draft);
    await expect(upload.openUploads.getByText('renewal.mp4')).toBeVisible();
  });
  await test.step('cancelling asks, then removes it', async () => {
    await upload.openUploads.getByRole('button', { name: /^Cancel upload/ }).click();
    await upload.question.getByRole('button', { name: 'Cancel upload' }).click();
    await expect(upload.openUploads).toHaveCount(0);
    await expect(upload.said).toHaveText('Upload canceled.');
    await page.reload();
    await expect(upload.openUploads).toHaveCount(0);
  });
});

test('a session that ends halfway pauses the upload until the person is back', async ({
  pageExpecting,
  request,
  signInAs,
}, testInfo) => {
  const page = await pageExpecting([...answered(401), STOPPED]);
  const upload = new VideoUploadPage(page);
  const token = await signInAs('author');
  await controlUploads(request, token, { op: 'hold', after: 3 });
  await upload.open(COURSES.draft);
  await upload.choose(await aFile(testInfo, 'renewal.mp4'));
  await expect(upload.bar).toBeVisible();
  await controlUploads(request, token, { op: 'fail', mode: 'signed_out' });
  await controlUploads(request, token, { op: 'hold', after: null });
  await expect(upload.text(/Sign in again in another tab/)).toBeVisible();
  await expectSound(page);
  await controlUploads(request, token, { op: 'fail', mode: null });
  await upload.button('Carry on').click();
  await expect(upload.done).toBeVisible();
});
