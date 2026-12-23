import { expect, test } from '../../../fixtures/test';
import { expectTouchTarget } from '../../../helpers/targets';
import { noMockApi } from '../../../helpers/mock-api';
import { EDGE_SIZES, SIZES } from '../../../helpers/sizes';
import { expectSound } from '../../../helpers/sound';
import { controlUploads, partsSeen } from '../../../helpers/uploads-api';
import { aFile, PARTS, VIDEO_BYTES } from '../../../helpers/video-files';
import { COURSES } from '../../../mock-api/courses-data';
import { PART_BYTES } from '../../../mock-api/video-part-size';
import { VideoUploadPage } from '../../../pages/video-upload-page';

test.skip(noMockApi, 'signs in through the mock API');

test('an author makes a course and uploads its video', async ({
  page,
  request,
  signInAs,
}, testInfo) => {
  const upload = new VideoUploadPage(page);
  const { courses } = upload;
  const token = await signInAs('author');
  await controlUploads(request, token, { op: 'hold', after: 3 });

  await test.step('a draft with nothing in it leads to the page that asks for a file', async () => {
    await upload.startWith('Packing a parcel');
    await expect(courses.heading('Upload a video')).toBeVisible();
    await expectSound(page);
  });

  await test.step('it says how far it is while sending', async () => {
    await upload.choose(await aFile(testInfo, 'packing a parcel.mp4'));
    await expect(upload.bar).toBeVisible();
    await expect(upload.text('Keep this page open until it is done.')).toBeVisible();
    await expect.poll(() => upload.bar.getAttribute('aria-valuenow')).not.toBe('0');
    await expect(upload.said).toContainText('% sent');
    await expectSound(page);
  });

  await test.step('it ends with the video in the course', async () => {
    await controlUploads(request, token, { op: 'hold', after: null });
    await expect(upload.done).toBeFocused();
    await expect(upload.text('packing a parcel.mp4, 12 min 34 s, 577 KB')).toBeVisible();
    await expectSound(page);
  });

  await test.step('every byte went once, each part with its exact length', async () => {
    const seen = await partsSeen(request, token);
    expect(seen.map(({ part }) => part).sort((a, b) => a - b)).toEqual(
      Array.from({ length: PARTS }, (_unused, index) => index + 1),
    );
    expect(seen.reduce((sum, { bytes }) => sum + bytes, 0)).toBe(VIDEO_BYTES);
    expect(Math.max(...seen.map(({ bytes }) => bytes))).toBe(PART_BYTES);
  });

  await test.step('the course names its file', async () => {
    await courses.link('Go to the course').click();
    await expect(courses.heading('Packing a parcel')).toBeVisible();
    await expect(courses.main.getByText('packing a parcel.mp4')).toBeVisible();
    await expect(courses.link('Replace the video')).toBeVisible();
  });
});

test('an uploaded video keeps its file when the course is changed', async ({ page, signInAs }) => {
  const { courses } = new VideoUploadPage(page);
  await signInAs('author');
  await courses.openCourse(COURSES.uploaded);
  await courses.link('Edit details').click();
  await expect(courses.field('Course name')).toBeVisible();
  await expect(courses.field('Address')).toHaveValue('');
  await expect(courses.field('Minutes')).toHaveCount(0);
  await expectSound(page);
  await courses.field('Done when they have watched').fill('75');
  await courses.button('Save changes').click();
  await expect(courses.main.getByText('9 min. Done when 75% of it has been watched')).toBeVisible();
  await expect(courses.main.getByText('warehouse-safety.mp4')).toBeVisible();
});

test('an uploaded video looks like any other video on its page, in the list and on Home', async ({
  page,
  signInAs,
}, testInfo) => {
  const upload = new VideoUploadPage(page);
  const { courses } = upload;
  await signInAs('author');
  await upload.startWith('A day at the counter');
  await upload.choose(await aFile(testInfo, 'counter.mp4'));
  await expect(upload.done).toBeVisible();

  await test.step('its page names the file, which nothing opens from there', async () => {
    await courses.link('Go to the course').click();
    await expect(courses.heading('A day at the counter')).toBeVisible();
    await expect(courses.details.getByText('Video', { exact: true })).toBeVisible();
    await expect(courses.main.getByText('counter.mp4')).toBeVisible();
    await expect(
      courses.main.getByText('12 min 34 s. Done when 90% of it has been watched'),
    ).toBeVisible();
    await expect(courses.main.getByRole('link', { name: /counter\.mp4/ })).toHaveCount(0);
    await expectSound(page);
  });
  await test.step('a new name leaves the file as it is', async () => {
    await courses.link('Edit details').click();
    await courses.field('Course name').fill('A day at the front desk');
    await courses.button('Save changes').click();
    await expect(courses.heading('A day at the front desk')).toBeVisible();
    await expect(courses.main.getByText('counter.mp4')).toBeVisible();
  });
  await test.step('it is published, and the list and Home show it', async () => {
    await courses.publishDraft();
    await expect(courses.heading('Your course is live')).toBeVisible();
    await courses.open();
    await expect(courses.course('A day at the front desk')).toContainText(/Video\s*Published/);
    await courses.open('/admin');
    const card = courses.main.getByRole('link', { name: /^A day at the front desk/ });
    await expect(card).toContainText('Published');
  });
});

test('a course made of modules is changed in its modules', async ({ page, signInAs }) => {
  const upload = new VideoUploadPage(page);
  await signInAs('author');
  await upload.open(COURSES.divided);
  await expect(upload.courses.heading('Content')).toBeVisible();
  await upload.courses.openCourse(COURSES.divided);
  await expect(upload.courses.link('Edit content')).toBeVisible();
  await expect(upload.courses.link('Upload a video')).toHaveCount(0);
});

test('a coach course has no video to upload', async ({ page, signInAs }) => {
  const upload = new VideoUploadPage(page);
  await signInAs('author');
  await upload.open(COURSES.coach);
  await expect(upload.courses.heading('Giving feedback with a coach')).toBeVisible();
  await expect(upload.courses.link('Upload a video')).toHaveCount(0);
  await expect(upload.courses.link('Replace the video')).toHaveCount(0);
});

test('replacing the video of a published course says what learners get', async ({
  page,
  signInAs,
}) => {
  const upload = new VideoUploadPage(page);
  await signInAs('author');
  await upload.courses.openCourse(COURSES.uploaded);
  await upload.courses.link('Replace the video').click();
  await expect(upload.courses.heading('Replace the video')).toBeVisible();
  await expect(upload.text(/learners get the new video as soon as it is ready/)).toBeVisible();
  await expectSound(page);
});

test('the page works at every size, before and while sending', async ({
  page,
  request,
  signInAs,
}, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'sets its own sizes');
  test.slow();
  const upload = new VideoUploadPage(page);
  const token = await signInAs('author');
  await controlUploads(request, token, { op: 'hold', after: 3 });
  const name = `${'a-very-long-file-name-without-a-single-space-'.repeat(4)}end.mp4`;
  const file = await aFile(testInfo, name);
  await upload.open(COURSES.uploaded);
  for (const sending of [false, true]) {
    if (sending) {
      await upload.choose(file);
      await expect(upload.bar).toBeVisible();
    }
    for (const { name: size, width, height, shell } of [...SIZES, ...EDGE_SIZES]) {
      await test.step(`${sending ? 'sending' : 'choosing'}, ${size}`, async () => {
        await page.setViewportSize({ width, height });
        await expectSound(page);
        if (shell === 'phone' && sending) {
          await expectTouchTarget(upload.button('Pause'), 'Pause');
          await expectTouchTarget(upload.button('Cancel upload'), 'Cancel upload');
        }
      });
    }
  }
  await controlUploads(request, token, { op: 'hold', after: null });
  await expect(upload.done).toBeVisible();
  await upload.courses.link('Go to the course').click();
  await expect(upload.courses.main.getByText(name)).toBeVisible();
  for (const { name: size, width, height } of [...SIZES, ...EDGE_SIZES]) {
    await test.step(`its course page, ${size}`, async () => {
      await page.setViewportSize({ width, height });
      await expectSound(page);
    });
  }
});
