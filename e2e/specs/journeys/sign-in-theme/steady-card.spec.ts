import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { showKeycloakPage } from '../../../helpers/keycloak-page';

const PHONE = { width: 360, height: 800 };
const SIZES = [
  { width: 1366, height: 768 },
  PHONE,
  { width: 768, height: 1024 },
  { width: 2560, height: 1440 },
];

const MOST_PX = 1;

/** Each form by the id Keycloak gives it, as tall as it is on Keycloak 26.8.4. */
const form = (id: string, height: number): string =>
  `<div id="${id}" style="height:${height}px"></div>`;
const PASSWORD = form('kc-form', 270);
const CODE = form('kc-otp-login-form', 235);
const QR = form('kc-totp-settings', 970);
const MESSAGE = '<div class="pf-v5-c-alert" style="height:87px"></div>';

/** The pages that are taller than the password page, or can be. */
const TALLER = {
  'the password page with a message': MESSAGE + PASSWORD,
  'the password page with other ways to sign in': `${PASSWORD}${form('kc-social-providers', 110)}`,
  'the page for a new password': form('kc-passwd-update-form', 395),
};

async function placeOf(page: Page, body: string): Promise<{ logo: number; card: number }> {
  await showKeycloakPage(page, body);
  const topOf = (selector: string) =>
    page.locator(selector).evaluate((part) => part.getBoundingClientRect().top);
  return { logo: await topOf('#kc-header-wrapper b'), card: await topOf('.pf-v5-c-login__main') };
}

test.describe('the sign-in theme', () => {
  for (const size of SIZES) {
    test(`the logo and the card stay still between the steps, ${size.width} x ${size.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      const start = await placeOf(page, PASSWORD);
      for (const [step, body] of Object.entries({ 'the code': CODE, 'the QR code': QR })) {
        const next = await placeOf(page, body);
        expect
          .soft(Math.abs(next.logo - start.logo), `logo, to ${step}`)
          .toBeLessThanOrEqual(MOST_PX);
        expect
          .soft(Math.abs(next.card - start.card), `card, to ${step}`)
          .toBeLessThanOrEqual(MOST_PX);
      }
    });
  }

  for (const [name, body] of Object.entries(TALLER)) {
    test(`${name} still fits a phone without scrolling`, async ({ page }) => {
      await page.setViewportSize(PHONE);
      await showKeycloakPage(page, body);
      await expect(page.locator('.pf-v5-c-login__main')).toBeInViewport({ ratio: 1 });
    });
  }
});
