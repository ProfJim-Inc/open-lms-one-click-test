import {
  expect,
  type Browser,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from '@playwright/test';
import { ADMIN_SIGN_IN } from '../../pages/admin-shell-page';
import { freshCode } from './one-time-code';

const WEB = 'http://localhost:3000';
const OWN_PASSWORD = process.env.PERSON_PASSWORD ?? '';
export const DESKTOP = { width: 1366, height: 768 };
export const PHONE = { width: 390, height: 844 };

export interface Someone {
  first: string;
  last: string;
  email: string;
}

const someone = (first: string, last: string): Someone => ({
  first,
  last,
  email: `${first}.${last}@example.test`.toLowerCase(),
});
export const FIRST_ADMIN: Someone = {
  first: 'Asha',
  last: 'Rao',
  email: process.env.BOOTSTRAP_ADMIN_EMAIL ?? '',
};
export const LEARNER = someone('Lena', 'Fischer');
export const CREATOR = someone('Omar', 'Haddad');
export const MANAGER = someone('Mei', 'Tanaka');
export const ADMIN = someone('Dara', 'Okafor');
/** The same lessons in other browsers, each with a person of their own. */
export const OTHER_BROWSERS = [
  {
    name: 'Firefox',
    engine: 'firefox',
    who: someone('Femi', 'Adeyemi'),
    looks: 'Desktop Firefox',
    prefs: {},
  },
  {
    // Stricter with a lesson's frame than WebKit on Linux: no cookies, and localStorage throws.
    name: 'Firefox that refuses to keep data for other sites',
    engine: 'firefox',
    who: someone('Stella', 'Berg'),
    looks: 'Desktop Firefox',
    prefs: { 'network.cookie.cookieBehavior': 1 },
  },
  {
    // Safari's engine, not Safari: the build for Linux has none of Apple's own parts.
    name: 'WebKit',
    engine: 'webkit',
    who: someone('Sofia', 'Rossi'),
    looks: 'Desktop Safari',
    prefs: {},
  },
] as const;
export const nameOf = ({ first, last }: Someone): string => `${first} ${last}`;

/** Server errors and uncaught page errors, from everyone's browser. */
export const problems: string[] = [];

/** A browser of their own, so nobody shares a session. */
export async function browserFor(
  browser: Browser,
  who: Someone,
  looks: BrowserContextOptions = {},
): Promise<Page> {
  const context = await browser.newContext({ ...looks, baseURL: WEB, viewport: DESKTOP });
  context.on('response', (answer) => {
    if (answer.status() >= 500) {
      const request = answer.request();
      problems.push(`${who.first}: ${answer.status()} ${request.method()} ${request.url()}`);
    }
  });
  context.on('weberror', (failure) => {
    problems.push(`${who.first}: ${failure.error().message}`);
  });
  return context.newPage();
}

/** Sends Keycloak's form and waits until it is gone. Opening a page sooner cancels the sign-in. */
async function send(field: Locator): Promise<void> {
  await field.press('Enter');
  await expect(field).toHaveCount(0, { timeout: 15_000 });
}

/** Name and password on Keycloak's own page, which is open. */
export async function fillSignIn(page: Page, who: Someone, password = OWN_PASSWORD): Promise<void> {
  await page.locator('input[name=username]').fill(who.email);
  await page.locator('input[name=password]').fill(password);
  await send(page.locator('input[name=password]'));
}

export async function signIn(page: Page, who: Someone, returnTo: string): Promise<void> {
  await page.goto(`/auth/sign-in?returnTo=${returnTo}`);
  await fillSignIn(page, who);
}

async function chooseOwnPassword(page: Page): Promise<void> {
  await page.locator('input[name=password-new]').fill(OWN_PASSWORD);
  await page.locator('input[name=password-confirm]').fill(OWN_PASSWORD);
  await send(page.locator('input[name=password-confirm]'));
}

async function giveName(page: Page, { first, last }: Someone): Promise<void> {
  await expect(page.locator('input[name=firstName]')).toBeVisible();
  await expect(page.getByText('Please specify this field')).toHaveCount(0);
  await page.locator('input[name=firstName]').fill(first);
  await page.locator('input[name=lastName]').fill(last);
  await send(page.locator('input[name=lastName]'));
}

/** Puts the secret Keycloak shows in an authenticator, and proves it with a code. */
export async function setUpCode(page: Page): Promise<string> {
  const secret = await page.locator('input[name=totpSecret]').inputValue();
  await page.locator('input[name=totp]').fill(await freshCode(page, secret));
  await send(page.locator('input[name=totp]'));
  return secret;
}

/**
 * What Keycloak asks of a new account that has a temporary password: a name, a one-time code and an
 * own password. Keycloak decides the order, so this takes the pages as they come, each of them once.
 */
export async function answerFirstSteps(
  page: Page,
  who: Someone,
  show: (step: string) => Promise<void>,
): Promise<string> {
  let secret = '';
  const steps = new Map([
    ['firstName', { shown: 'name', answer: () => giveName(page, who) }],
    ['totp', { shown: 'code', answer: async () => void (secret = await setUpCode(page)) }],
    ['password-new', { shown: 'own-password', answer: () => chooseOwnPassword(page) }],
  ]);
  while (steps.size > 0) {
    const fields = [...steps.keys()].map((name) => `input[name=${name}]`);
    const open = page.locator(fields.join(', '));
    await expect(open).toBeVisible({ timeout: 15_000 });
    const name = (await open.getAttribute('name')) ?? '';
    const step = steps.get(name);
    steps.delete(name);
    await show(step?.shown ?? name);
    await step?.answer();
  }
  return secret;
}

export async function enterCode(page: Page, secret: string): Promise<void> {
  await page.locator('input[name=otp]').fill(await freshCode(page, secret));
  await send(page.locator('input[name=otp]'));
}

/** From the page that says why the admin area is closed, and in again from where that leads. */
export async function signOutAndIn(page: Page, who: Someone): Promise<void> {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: ADMIN_SIGN_IN })).toBeVisible();
  await page.getByRole('textbox', { name: 'Work email' }).fill(who.email);
  await page.getByRole('button', { name: 'Continue' }).click();
  // Keycloak has the email, and its address does not.
  await expect(page.locator('input[name=username]')).toHaveValue(who.email);
  expect(decodeURIComponent(page.url())).not.toContain(who.email);
  // The same heading as on the page before. Keycloak cleans the message it comes from.
  await expect(page.locator('#kc-header p').first()).toContainText('learning that sticks');
  await fillSignIn(page, who);
}
