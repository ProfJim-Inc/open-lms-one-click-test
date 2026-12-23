import { expect, type Locator, type Page } from '@playwright/test';
import { AdminShellPage } from '../../pages/admin-shell-page';
import { courseOn } from './lessons';
import { bothSizes } from './pictures';

const PATH = '/admin/brand';
export const MAIN_COLOR = '#7A1F2B';
export const ACCENT_COLOR = '#C2410C';
const STANDARD_MAIN = '#10515A';
const STANDARD_ACCENT = '#D9A73E';
const OWN_LOGO = /\/learner-api\/me\/logo\?v=/;
const OWN_PICTURE = /\/learner-api\/me\/background\?v=/;

// Made up for this run: a white sail in a ring.
const LOGO = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320">' +
    '<circle cx="160" cy="160" r="140" fill="none" stroke="#fff" stroke-width="20"/>' +
    '<path d="M150 70v150H80zM170 100l70 120h-70z" fill="#fff"/></svg>',
);

/** A room at dusk, drawn by the browser and as large as a photo. */
async function room(page: Page): Promise<Buffer> {
  const address = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1350;
    const pen = canvas.getContext('2d');
    if (pen === null) {
      return '';
    }
    const paint = (color: string, x: number, y: number, width: number, height: number): void => {
      pen.fillStyle = color;
      pen.fillRect(x, y, width, height);
    };
    const sky = pen.createLinearGradient(0, 0, 0, 900);
    sky.addColorStop(0, '#3b5b8c');
    sky.addColorStop(1, '#f2b279');
    pen.fillStyle = sky;
    pen.fillRect(0, 0, 2400, 950);
    paint('#6b4a35', 0, 950, 2400, 400);
    [0, 790, 1580, 2370].forEach((x) => paint('#2c2320', x, 0, 30, 950));
    paint('#8a3b3b', 300, 820, 760, 260);
    paint('#d9c7a8', 1500, 900, 520, 60);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(address.split(',')[1] ?? '', 'base64');
}

const button = (page: Page, name: string): Locator =>
  page.getByRole('main').getByRole('button', { name, exact: true });

async function openBrand(page: Page): Promise<void> {
  await new AdminShellPage(page).openShell(PATH);
  await expect(button(page, 'Publish')).toBeVisible();
}

async function publish(page: Page): Promise<void> {
  await button(page, 'Publish').click();
  await expect(page.getByText('Published. People see it')).toBeVisible();
}

async function setColor(page: Page, label: string, value: string): Promise<void> {
  await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
  await page.getByRole('dialog').getByRole('textbox').first().fill(value);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: `${label}, ${value}` })).toBeVisible();
}

export async function changeEverything(page: Page): Promise<void> {
  await openBrand(page);
  await setColor(page, 'Main color', MAIN_COLOR);
  await setColor(page, 'Accent color', ACCENT_COLOR);
  const logo = { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: LOGO };
  await page.getByLabel('Choose a logo', { exact: true }).first().setInputFiles(logo);
  await expect(page.getByRole('img', { name: 'Your logo' })).toBeVisible();
  const picture = { name: 'room.png', mimeType: 'image/png', buffer: await room(page) };
  await page.getByLabel('Choose a picture', { exact: true }).first().setInputFiles(picture);
  await expect(button(page, 'Use the standard picture')).toBeVisible();
  await publish(page);
}

/** After a reload, so from the database and not from what the page still held. */
export async function expectChangeKept(page: Page): Promise<void> {
  await openBrand(page);
  await expect(page.getByRole('button', { name: `Main color, ${MAIN_COLOR}` })).toBeVisible();
  await expect(page.getByRole('button', { name: `Accent color, ${ACCENT_COLOR}` })).toBeVisible();
  await bothSizes(page, 'brand-published');
}

export async function goBackToStandard(page: Page): Promise<void> {
  await openBrand(page);
  await button(page, 'Use the standard colors').click();
  await button(page, 'Remove').click();
  await button(page, 'Use the standard picture').click();
  await publish(page);
  await openBrand(page);
  await expect(page.getByRole('button', { name: `Main color, ${STANDARD_MAIN}` })).toBeVisible();
  await expect(
    page.getByRole('button', { name: `Accent color, ${STANDARD_ACCENT}` }),
  ).toBeVisible();
  await expect(page.getByRole('img', { name: 'Your logo' })).toHaveCount(0);
  await expect(button(page, 'Use the standard picture')).toHaveCount(0);
  await bothSizes(page, 'brand-standard-again');
}

interface Look {
  button: string;
  picture: string;
}

/** What the learner screens are drawn with, as the browser worked it out. */
const lookOf = (page: Page): Promise<Look> =>
  page
    .locator('[data-menu]')
    .first()
    .evaluate((shell) => ({
      button: getComputedStyle(shell).getPropertyValue('--solid').trim(),
      picture: getComputedStyle(shell, '::before').backgroundImage,
    }));

const logoOn = (page: Page): Locator => page.locator('header img').first();

/** The address in the page is not enough: the server must hand the picture over too. */
async function expectPictureServed(page: Page, picture: string): Promise<void> {
  const address = /url\("?([^")]*\/learner-api\/[^")]+)"?\)/.exec(picture)?.[1] ?? '';
  const answer = await page.request.get(address);
  expect(answer.status(), address).toBe(200);
  expect(answer.headers()['content-type']).toMatch(/^image\//);
}

export async function expectOwnLook(page: Page): Promise<void> {
  await expect(logoOn(page)).toHaveAttribute('src', OWN_LOGO);
  const drawn = (image: HTMLImageElement): boolean => image.complete && image.naturalWidth > 0;
  await expect.poll(() => logoOn(page).evaluate(drawn)).toBe(true);
  const look = await lookOf(page);
  expect(look.button).toBe(ACCENT_COLOR);
  expect(look.picture).toMatch(OWN_PICTURE);
  await expectPictureServed(page, look.picture);
}

export async function expectStandardLook(page: Page): Promise<void> {
  await expect(page.locator('header img[src*="/learner-api/me/logo"]')).toHaveCount(0);
  const look = await lookOf(page);
  expect(look.button).toBe('');
  expect(look.picture).not.toMatch(OWN_PICTURE);
}

/** A course they have finished is not on the first list they see. */
export async function openFinishedCourse(page: Page, title: string): Promise<void> {
  await page.goto('/courses');
  await page.getByRole('button', { name: 'Finished' }).click();
  await courseOn(page, title).getByRole('link').first().click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}
