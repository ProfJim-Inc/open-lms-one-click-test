import { expect, test } from '../../../fixtures/learner';
import { noMockApi } from '../../../helpers/mock-api';
import { controlPackages, packagesLog, packagesSeen } from '../../../helpers/packages-api';
import { expectSound } from '../../../helpers/sound';
import { aZip, LARGE_BYTES, SCORM } from '../../../helpers/zip-files';
import { COURSES } from '../../../mock-api/courses-data';
import { PackageUploadPage } from '../../../pages/package-upload-page';

const UPLOAD = String.raw`/admin-api/courses/\S*/package/\w+`;
const answered = (status: number): RegExp[] => [
  new RegExp(`HTTP ${status}: .*${UPLOAD}`),
  new RegExp(`status of ${status}`),
];
const STOPPED = new RegExp(String.raw`request failed: .*${UPLOAD}\S* \(net::ERR_ABORTED\)`);

test.skip(noMockApi, 'signs in through the mock API');

test('a zip that is not a package is explained, and nothing is sent', async ({
  page,
  request,
  signInAs,
}, testInfo) => {
  const upload = new PackageUploadPage(page);
  const token = await signInAs('author');
  await upload.open(COURSES.empty);

  await upload.choose(await aZip(testInfo, 'whole folder.zip', ['course/imsmanifest.xml']));
  await expect(upload.refused('whole folder.zip')).toBeFocused();
  await expect(upload.text(/The package is inside a folder in this zip/)).toBeVisible();
  await expectSound(page);

  await upload.choose(await aZip(testInfo, 'holiday.zip', ['beach.png']));
  await expect(upload.refused('holiday.zip')).toBeFocused();
  await expect(upload.text(/not a package this LMS can play/)).toBeVisible();
  expect(await packagesSeen(request, token)).toEqual([]);
});

test('a refused package says every reason, and a better one can follow', async ({
  pageExpecting,
  request,
  signInAs,
}, testInfo) => {
  const page = await pageExpecting(answered(422));
  const upload = new PackageUploadPage(page);
  const token = await signInAs('author');
  const problems = ['multi_sco_unsupported', 'manifest_invalid', 'manifest_invalid'];
  await controlPackages(request, token, { op: 'refuse', code: 'package_refused', problems });
  await upload.open(COURSES.empty);
  const file = await aZip(testInfo, 'height.zip', SCORM);
  await upload.choose(file);
  await expect(upload.refused('height.zip')).toBeFocused();
  await expect(upload.text(/It holds more than one lesson/)).toBeVisible();
  await expect(upload.text(/has mistakes in it/)).toHaveCount(1);
  await expect(upload.courses.main).not.toContainText('mock package_refused');
  await expectSound(page);

  await controlPackages(request, token, { op: 'refuse', code: null });
  await upload.choose(file);
  await expect(upload.done).toBeVisible();
});

for (const { code, status, course, says } of [
  { code: 'conflict', status: 409, course: COURSES.draft, says: /keeps its type once people/ },
  {
    code: 'content_unavailable',
    status: 503,
    course: COURSES.empty,
    says: /not set up on this LMS/,
  },
  { code: 'payload_too_large', status: 413, course: COURSES.empty, says: /It is over 512 MB/ },
] as const) {
  test(`the LMS answers ${code}: the page says what to do`, async ({
    pageExpecting,
    request,
    signInAs,
  }, testInfo) => {
    const page = await pageExpecting(answered(status));
    const upload = new PackageUploadPage(page);
    const token = await signInAs('author');
    await controlPackages(request, token, { op: 'refuse', code });
    await upload.open(course);
    await upload.choose(await aZip(testInfo, 'height.zip', SCORM));
    await expect(upload.refused('height.zip')).toBeFocused();
    await expect(upload.text(says)).toBeVisible();
  });
}

test('leaving asks first, and Cancel stops the sending', async ({
  pageExpecting,
  request,
  signInAs,
}, testInfo) => {
  const page = await pageExpecting([STOPPED]);
  const upload = new PackageUploadPage(page);
  const { courses } = upload;
  const token = await signInAs('author');
  await controlPackages(request, token, { op: 'hold', at: 'sending' });
  await courses.openCourse(COURSES.packaged);
  await courses.link('Replace the package').click();
  await upload.choose(await aZip(testInfo, 'large.zip', SCORM, LARGE_BYTES));
  await expect(upload.bar).toBeVisible();

  await test.step("the browser's Back asks before it leaves", async () => {
    await page.evaluate(() => window.history.back());
    await expect(upload.question).toContainText('Leave while the package is being sent?');
    await upload.question.getByRole('button', { name: 'Stay here' }).click();
    await expect(upload.bar).toBeVisible();
  });

  await test.step('a link asks before it leaves', async () => {
    await courses.main.getByRole('link', { name: 'Working at height' }).click();
    await expect(upload.question).toContainText('Leave while the package is being sent?');
    await expectSound(page);
    await upload.question.getByRole('button', { name: 'Stay here' }).click();
    await expect(upload.bar).toBeVisible();
  });

  await test.step('Cancel goes back to choosing, and the course stays as it was', async () => {
    await courses.button('Cancel upload').click();
    await expect(upload.said).toHaveText('Upload cancelled.');
    await expect(courses.button('Choose a file')).toBeVisible();
    await controlPackages(request, token, { op: 'hold', at: null });
    await courses.main.getByRole('link', { name: 'Working at height' }).click();
    await expect(courses.link('Replace the package')).toBeVisible();
    await expect.poll(() => packagesLog(request, token)).toEqual({ seen: [], cut: 1 });
  });
});
