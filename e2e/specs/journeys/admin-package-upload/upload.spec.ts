import { expect, test } from '../../../fixtures/test';
import { noMockApi } from '../../../helpers/mock-api';
import { controlPackages, packagesSeen } from '../../../helpers/packages-api';
import { EDGE_SIZES, SIZES } from '../../../helpers/sizes';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { aZip, CMI5, LARGE_BYTES, SCORM, sizeOf } from '../../../helpers/zip-files';
import { COURSES } from '../../../mock-api/courses-data';
import { ModulesPage } from '../../../pages/modules-page';
import { PackageUploadPage } from '../../../pages/package-upload-page';

/** What the mock API says every package calls itself. */
const LESSON = 'Working at height, the basics';

test.skip(noMockApi, 'signs in through the mock API');

test('an author makes a course from a SCORM package and publishes it', async ({
  page,
  request,
  signInAs,
}, testInfo) => {
  const upload = new PackageUploadPage(page, 'dialog');
  const { courses } = upload;
  const modules = new ModulesPage(page);
  const token = await signInAs('author');
  const file = await aZip(testInfo, 'working at height.zip', SCORM);
  await controlPackages(request, token, { op: 'hold', at: 'checking' });

  await test.step('the dialog asks for a file, and says that the draft is saved first', async () => {
    await courses.startCourse('Working safely at height');
    await expectSound(page);
    await modules.startPackage('Untitled');
    await expect(upload.text(/The course is saved as a draft first/)).toBeVisible();
    await expectSound(page);
  });

  await test.step('it says when everything is sent and the LMS is checking', async () => {
    await upload.choose(file);
    await expect(upload.checking).toBeVisible();
    await expect(upload.said).toHaveText('Checking the package');
    await expectSound(page);
  });

  await test.step('it ends with what was added', async () => {
    await controlPackages(request, token, { op: 'hold', at: null });
    await expect(upload.done).toBeFocused();
    await expect(upload.text('SCORM 2004, 48 files, 12 MB unpacked')).toBeVisible();
    await expectSound(page);
    expect(await packagesSeen(request, token)).toEqual([
      { kind: 'scorm', bytes: await sizeOf(file), type: 'application/zip' },
    ]);
  });

  await test.step('the course says what it is, and can be published', async () => {
    await courses.dialogButton('Done').click();
    await modules.expectOutline([['Untitled', LESSON]]);
    await courses.toPreview('Working safely at height');
    await expect(courses.main.getByText(LESSON)).toBeVisible();
    await expect(courses.details.getByText('SCORM package')).toBeVisible();
    await expect(courses.main.getByText(/reports that the learner has finished/)).toBeVisible();
    await expectSound(page);
    await courses.button('Publish course').click();
    await expect(courses.heading('Your course is live')).toBeVisible();
  });
});

test('a cmi5 package goes to the address for cmi5', async ({
  page,
  request,
  signInAs,
}, testInfo) => {
  const upload = new PackageUploadPage(page);
  const token = await signInAs('author');
  await upload.courses.openCourse(COURSES.packaged);
  await upload.courses.link('Replace the package').click();
  await upload.choose(await aZip(testInfo, 'induction.zip', CMI5));
  await expect(upload.done).toBeVisible();
  await expect(upload.text('cmi5, 48 files, 12 MB unpacked')).toBeVisible();
  expect((await packagesSeen(request, token)).map(({ kind }) => kind)).toEqual(['cmi5']);
  // The course page kept for Back was made while the course had a SCORM package.
  await page.goBack();
  await expect(upload.courses.details.getByText('cmi5 package')).toBeVisible();
});

test('a new package takes the place of the last, with what is worth knowing about it', async ({
  page,
  request,
  signInAs,
}, testInfo) => {
  const upload = new PackageUploadPage(page);
  const token = await signInAs('author');
  const warnings = ['launch-on-web', 'sequencing-rules-not-enforced', 'missing-title'];
  await controlPackages(request, token, { op: 'warn', warnings });
  await upload.courses.openCourse(COURSES.packaged);
  await upload.courses.link('Replace the package').click();
  await expect(upload.courses.heading('Replace the package')).toBeVisible();
  await expect(upload.text(/finish on the package they started with/)).toBeVisible();
  await expect(upload.text(/learners get the new package as soon as it is added/)).toBeVisible();
  await expectSound(page);

  await upload.choose(await aZip(testInfo, 'height, second edition.zip', SCORM));
  await expect(upload.done).toBeFocused();
  await expect(upload.text(/Part of it is on the web/)).toBeVisible();
  await expect(upload.text(/rules about order and scoring/)).toBeVisible();
  await expect(upload.text('missing-title')).toBeHidden();
  await upload.text('Technical details').press('Enter');
  await expect(upload.text('missing-title')).toBeVisible();
  await expectSound(page);
});

test('a course with a package is changed by name and description only', async ({
  page,
  signInAs,
}) => {
  const { courses } = new PackageUploadPage(page);
  await signInAs('author');
  await courses.openCourse(COURSES.packaged);
  await courses.link('Edit details').click();
  await expect(courses.field('Course name')).toBeVisible();
  await expect(courses.field('Address')).toHaveCount(0);
  await expectSound(page);
  await courses.field('Course name').fill('Working at height, 2027');
  await courses.button('Save changes').click();
  await expect(courses.heading('Working at height, 2027')).toBeVisible();
  await expect(courses.details.getByText('SCORM package')).toBeVisible();
});

// Next keeps only the first 10 MB of a request that passes its proxy, and corrects its length to
// match, so only the bytes that reach the API show that a file was cut.
test('a large package reaches the API whole', async ({ page, request, signInAs }, testInfo) => {
  test.slow();
  const upload = new PackageUploadPage(page);
  const token = await signInAs('author');
  const file = await aZip(testInfo, 'forklift training.zip', SCORM, LARGE_BYTES);
  await upload.open(COURSES.empty);
  await upload.choose(file);
  await expect
    .poll(async () => (await packagesSeen(request, token)).map(({ bytes }) => bytes), {
      timeout: 60_000,
    })
    .toEqual([await sizeOf(file)]);
  await expect(upload.done).toBeVisible();
});

test('the page works at every size, before and while sending', async ({
  page,
  request,
  signInAs,
}, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'sets its own sizes');
  test.slow();
  const upload = new PackageUploadPage(page);
  const token = await signInAs('author');
  await controlPackages(request, token, { op: 'hold', at: 'sending' });
  // Wider than a phone, yet short enough for Windows: Chromium there reads a file as empty once its
  // whole path has 260 characters.
  const name = `${'without-a-single-space-'.repeat(3)}end.zip`;
  const file = await aZip(testInfo, name, SCORM, LARGE_BYTES);
  await upload.open(COURSES.packaged);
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
          await expectTouchTarget(upload.courses.button('Cancel upload'), 'Cancel upload');
        }
      });
    }
  }
});
