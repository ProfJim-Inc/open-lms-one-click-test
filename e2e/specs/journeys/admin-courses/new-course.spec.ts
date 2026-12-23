import type { Locator } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { expectNoHorizontalOverflow } from '../../../helpers/layout';
import { noMockApi } from '../../../helpers/mock-api';
import { EDGE_SIZES, SIZES } from '../../../helpers/sizes';
import { expectSound } from '../../../helpers/sound';
import { COURSES } from '../../../mock-api/courses-data';
import { CoursesPage } from '../../../pages/courses-page';
import { ModulesPage } from '../../../pages/modules-page';

const VIDEO = 'https://media.example.org/new-tour.mp4';
const LONG_NAME = `Handling ${'Donaudampfschifffahrtsgesellschaft'.repeat(3)} questions`;
const LONG_ADDRESS = `https://learn.example.org/${'price-objections-'.repeat(12)}end`;

const LONG = 180_000;
// Scrolling stops on a whole pixel, which can leave a fraction of one hidden.
const WHOLE = 0.98;
const PHONES = [
  [390, 844],
  [375, 667],
  [361, 640],
  [844, 390],
  [667, 375],
  [568, 320],
] as const;

test.skip(noMockApi, 'signs in through the mock API');

test('an author adds a video, gives its length and publishes it', async ({ page, signInAs }) => {
  const courses = new CoursesPage(page);
  const modules = new ModulesPage(page);
  await signInAs('author');
  await courses.open();

  await test.step('a course without a name goes no further', async () => {
    await courses.button('New course').click();
    await expect(courses.heading('Name your course')).toBeVisible();
    await courses.button('Next: add content').click();
    await expect(courses.field('Course name')).toBeFocused();
    await expect(courses.field('Course name')).toHaveAttribute('aria-invalid', 'true');
    await expectSound(page);
  });

  await test.step('its content is a video, with a package offered beside it, and the dialog stays for more', async () => {
    await courses.field('Course name').fill('New product tour');
    await courses.button('Next: add content').click();
    await expect(courses.heading('Content')).toBeFocused();
    await expect(courses.main.getByText('Nothing in this module yet')).toBeVisible();
    await expectSound(page);
    await courses.startItem();
    await expect(courses.dialog.getByRole('radio', { name: /package/ })).toBeVisible();
    await courses.dialogButton('Add').click();
    await expect(courses.dialogField('Address')).toBeFocused();
    await courses.dialog.getByRole('radio', { name: 'A video' }).check();
    await courses.dialogField('Address').fill(VIDEO);
    await expectSound(page);
    await courses.dialogButton('Add').click();
    await expect(courses.dialog.getByRole('status')).toContainText('new-tour.mp4 added');
    await expect(courses.dialogField('Address')).toHaveValue('');
    await courses.dialogButton('Done').click();
    await expect(courses.dialog).toHaveCount(0);
    await expect(
      courses.main.getByText('media.example.org/new-tour.mp4', { exact: true }),
    ).toBeVisible();
    await expectSound(page);
  });

  await test.step('the browser goes back a step, and nothing typed is lost', async () => {
    await page.goBack();
    await expect(courses.field('Course name')).toHaveValue('New product tour');
    await page.goForward();
    await expect(
      courses.main.getByText('media.example.org/new-tour.mp4', { exact: true }),
    ).toBeVisible();
  });

  await test.step('a video without its length is saved, but cannot be published', async () => {
    await courses.toPreview('New product tour');
    await expect(courses.main.getByText(/Give each video its length/)).toBeVisible();
    await expect(courses.button('Publish course')).toHaveCount(0);
    await expectSound(page);
    await courses.button('Save as draft').click();
    await expect(courses.heading('New product tour')).toBeVisible();
    await expect(courses.main.getByText(/Course saved as a draft/)).toBeVisible();
    await expect(courses.button('Next: preview')).toHaveCount(0);
    await expectSound(page);
  });

  await test.step('with its length it can be published, and the page says it is live', async () => {
    await courses.link('Add the length').click();
    await modules.choose(modules.itemMenu('media.example.org/new-tour.mp4'), 'Change');
    await courses.dialogField('Minutes').fill('12');
    await courses.dialogField('Seconds').fill('34');
    await courses.dialogButton('Save').click();
    await courses.publishDraft();
    await expect(courses.heading('Your course is live')).toBeVisible();
    await expectSound(page);
  });

  await test.step('an author sees who enrols people, not who is enrolled', async () => {
    await courses.button('Open the course page').click();
    await expect(courses.main.getByText(/Admins enrol people/)).toBeVisible();
    await expect(courses.button('Enrol people')).toHaveCount(0);
  });
});

test('a new course is published from its last step', async ({ page, signInAs }) => {
  const courses = new CoursesPage(page);
  await signInAs('admin');
  await courses.startCourse('Price talk');
  await courses.addPage('https://learn.example.org/price-talk');
  await courses.toPreview('Price talk');
  await expectSound(page);
  await courses.button('Publish course').click();
  await expect(courses.heading('Your course is live')).toBeVisible();
  await expect(courses.main.getByText('Price talk')).toBeVisible();
  await expectSound(page);
});

/** On screen with nothing over it: a trial click fails when a bar lies on the button. */
async function expectPressable(button: Locator): Promise<void> {
  await expect(button).toBeInViewport({ ratio: WHOLE });
  await button.click({ trial: true });
}

async function expectApart(left: Locator, right: Locator): Promise<void> {
  const [from, to] = [await left.boundingBox(), await right.boundingBox()];
  expect((from?.x ?? Infinity) + (from?.width ?? 0)).toBeLessThanOrEqual(to?.x ?? 0);
}

test('Next and Back stay on a phone screen, upright and on its side', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.skip(isMobile, 'sets its own sizes');
  const courses = new CoursesPage(page);
  await signInAs('author');
  for (const [width, height] of PHONES) {
    await test.step(`${width} x ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await courses.startCourse('Price talk');
      await courses.addPage('https://learn.example.org/price-talk');
      await expectPressable(courses.button('Back'));
      await expectPressable(courses.button('Next: preview'));
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expectPressable(courses.button('Back'));
      await courses.button('Next: preview').click();
      await expect(courses.heading('Preview and publish')).toBeFocused();
      await expectNoHorizontalOverflow(page);
      await expectPressable(courses.button(/^Save/));
      await expectPressable(courses.button(/^Publish/));
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expectPressable(courses.button(/^Publish/));
      if (width > height) {
        const steps = courses.main.getByRole('navigation', { name: 'Steps' });
        await expectApart(courses.button('Back'), steps.locator('b'));
        await expectApart(steps.getByText('Step 3 of 3'), courses.button(/^Save/));
      }
    });
  }
});

test('turning the phone keeps the open dialog and what is typed', async ({
  page,
  signInAs,
  isMobile,
}) => {
  test.skip(isMobile, 'sets its own sizes');
  const courses = new CoursesPage(page);
  await signInAs('author');
  await page.setViewportSize({ width: 844, height: 390 });
  await courses.startCourse('Price talk');
  await courses.startItem();
  await courses.dialogField('Address').fill('https://learn.example.org/a');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(courses.dialogField('Address')).toHaveValue('https://learn.example.org/a');
  await expectPressable(courses.dialogButton('Add'));
});

test('one course and the three steps fit every size', async ({ page, signInAs, isMobile }) => {
  test.skip(isMobile, 'sets its own sizes');
  test.setTimeout(LONG);
  const courses = new CoursesPage(page);
  await signInAs('admin');
  for (const { name, width, height } of [...SIZES, ...EDGE_SIZES]) {
    await test.step(name, async () => {
      await page.setViewportSize({ width, height });
      await courses.openCourse(COURSES.longTitle);
      await expectSound(page);
      await courses.startCourse(LONG_NAME);
      await expectSound(page);
      await courses.addPage(LONG_ADDRESS);
      await courses.button('Next: preview').click();
      await expectSound(page);
      await courses.button(/^Publish/).scrollIntoViewIfNeeded();
      await expectPressable(courses.button(/^Publish/));
    });
  }
});
