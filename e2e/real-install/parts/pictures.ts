import { expect, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow } from '../../helpers/layout';
import { DESKTOP, PHONE } from './people';

let taken = 0;

async function take(page: Page, name: string, fullPage: boolean): Promise<void> {
  taken += 1;
  const path = `real-install/out/${String(taken).padStart(2, '0')}-${name}.png`;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path,
    fullPage,
    animations: 'disabled',
    // Whoever reads the code in the picture can make this person's one-time codes.
    mask: [page.locator('#kc-totp-secret-qr-code')],
  });
}

/** The page as it is, once it is drawn: a page still loading has no main heading. */
export async function picture(page: Page, name: string, fullPage = true): Promise<void> {
  await expect(page.locator('h1').first()).toBeAttached();
  await take(page, name, fullPage);
}

/** A course that is playing, as far as the screen goes: a full-page picture leaves SCORM's frame out. */
export const playing = (page: Page, name: string): Promise<void> => bothSizes(page, name, false);

/** The same page on a desktop and on a phone, which it has to fit. */
export async function bothSizes(page: Page, name: string, fullPage = true): Promise<void> {
  await picture(page, name, fullPage);
  await page.setViewportSize(PHONE);
  // The page needs a moment to lay itself out again. One that is really too wide stays too wide.
  await expect(() => expectNoHorizontalOverflow(page)).toPass({ timeout: 5_000 });
  await picture(page, `${name}-phone`, fullPage);
  await page.setViewportSize(DESKTOP);
}
