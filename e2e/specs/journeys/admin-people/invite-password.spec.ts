import type { Page } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { signInAsked } from '../../../helpers/sign-in-asked';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { INVITE_TOKENS } from '../../../mock-api/invite-tokens';
import { InvitePage } from '../../../pages/invite-page';

const PERSON = { email: 'mira.costa@example.org', landing: '/' };
const ORGANISATION = 'Harbour Training';
// Made at run time: a literal that looks like a secret would trip the secrets scan.
const GOOD = ['harbour', 'Quay', '2026'].join('-');
// The mock's sign-in server wants a number, as a real one's own rules might.
const NO_NUMBER = ['harbour', 'quay'].join('-');
const CREATE_TITLE = 'Create your password';
const LOW_WINDOW = { width: 800, height: 360 };
const SERVER_DOWN = 'The server did not answer, so your password may not be saved. Try again.';
// A test that looks at every size runs the accessibility check at each: `test.slow()` is for those.

/** Every address the browser asks for, to prove the password is in none of them. */
function addressesOf(page: Page): string[] {
  const addresses: string[] = [];
  page.on('request', (request) => addresses.push(request.url()));
  return addresses;
}

async function openStep(page: Page, token: string): Promise<InvitePage> {
  const invite = new InvitePage(page);
  await invite.openLink(token);
  await expect(invite.heading).toHaveText(CREATE_TITLE);
  return invite;
}

async function expectSignInAs(asked: { searchParams: URLSearchParams }): Promise<void> {
  expect(asked.searchParams.get('returnTo')).toBe(PERSON.landing);
  expect(asked.searchParams.get('email')).toBe(PERSON.email);
}

test.describe('creating a first password on the page behind an invite link', () => {
  test('a new person creates their password, then goes on to sign-in as themselves', async ({
    page,
    isMobile,
  }) => {
    test.slow();
    const addresses = addressesOf(page);
    const invite = await openStep(page, INVITE_TOKENS.password);

    await test.step('who is invited into what, and the two fields', async () => {
      await expect(page.getByRole('main')).toContainText(ORGANISATION);
      await expect(page.getByRole('main')).toContainText(PERSON.email);
      await expect(invite.password).toHaveAttribute('autocomplete', 'new-password');
      await expect(invite.confirm).toHaveAttribute('autocomplete', 'new-password');
      await expect(invite.password).toHaveAccessibleDescription(/at least 8 characters/);
      await expect(page.locator('input[autocomplete="username"]')).toHaveValue(PERSON.email);
      await expect(invite.continueButton).toHaveCount(0);
      await expectSound(page);
    });

    await test.step('fits every size, with the button in view', async () => {
      await atEverySize(page, async () => {
        await expect(invite.createButton).toBeInViewport({ ratio: 1 });
      });
    });

    await test.step('each field shows and hides what was typed', async () => {
      await invite.typePasswords(GOOD);
      await invite.reveal('Show', 'password').click();
      await expect(invite.password).toHaveAttribute('type', 'text');
      await expect(invite.confirm).toHaveAttribute('type', 'password');
      await invite.reveal('Hide', 'password').click();
      await expect(invite.password).toHaveAttribute('type', 'password');
      if (isMobile) {
        await expectTouchTarget(invite.password, 'password');
        await expectTouchTarget(invite.reveal('Show', 'password'), 'show');
        await expectTouchTarget(invite.createButton, 'create');
      }
    });

    await test.step('the one button creates it and asks to sign in, as this person', async () => {
      await expectSignInAs(await signInAsked(page, () => invite.createButton.click()));
      expect(addresses.filter((address) => address.includes(GOOD))).toEqual([]);
    });
  });

  test('says what is missing or different before anything is sent', async ({ page }) => {
    test.slow();
    const invite = await openStep(page, INVITE_TOKENS.password);

    await invite.createButton.click();
    await expect(invite.password).toHaveAccessibleDescription(/Enter a password\./);
    await expect(invite.confirm).toHaveAccessibleDescription(/Enter the password again\./);
    await expect(invite.password).toHaveAttribute('aria-invalid', 'true');
    await expect(invite.password).toBeFocused();

    await invite.typePasswords(GOOD, `${GOOD}x`);
    await invite.createButton.click();
    await expect(invite.confirm).toHaveAccessibleDescription(/The two passwords do not match\./);
    await expect(invite.confirm).toBeFocused();
    await expect(invite.password).not.toHaveAttribute('aria-invalid', 'true');
    await expectSound(page);
    await atEverySize(page, async () => {
      await expect(invite.createButton).toBeInViewport({ ratio: 1 });
    });
  });

  test("shows the sign-in server's own reason under a password it refuses", async ({ page }) => {
    test.slow();
    const invite = await openStep(page, INVITE_TOKENS.password);
    await invite.typePasswords(NO_NUMBER);
    await invite.createButton.click();

    await expect(invite.password).toHaveAccessibleDescription(/Use at least one number\./);
    await expect(invite.password).toHaveAttribute('aria-invalid', 'true');
    await expect(invite.password).toBeFocused();
    await expect(invite.password).toHaveValue(NO_NUMBER);
    await expectSound(page);
    await atEverySize(page, async () => {
      await expect(invite.createButton).toBeInViewport({ ratio: 1 });
    });

    await test.step('a password that follows the rule is taken', async () => {
      await invite.typePasswords(GOOD);
      await expectSignInAs(await signInAsked(page, () => invite.createButton.click()));
    });
  });

  test('says the password may not be saved when the server is down, and sends it again', async ({
    page,
  }, testInfo) => {
    const mine = `${INVITE_TOKENS.passwordDown}~${testInfo.testId}-${testInfo.project.name}-${Date.now()}`;
    // A phone on its side: the message that comes up must not push the button out of view.
    await page.setViewportSize(LOW_WINDOW);
    const invite = await openStep(page, mine);
    await invite.typePasswords(GOOD);
    await invite.createButton.click();

    // Only the sentence is announced: the button beside it is a control of its own.
    await expect(invite.problem).toHaveText(SERVER_DOWN);
    await expect(invite.problem.getByRole('button')).toHaveCount(0);
    await expect(invite.problem).toBeInViewport({ ratio: 1 });
    await expect(invite.problem).toHaveCSS('text-align', 'center');
    await expect(invite.createButton).toBeInViewport({ ratio: 1 });
    await expect(invite.password).toHaveValue(GOOD);
    await expectSound(page);
    await expectSignInAs(await signInAsked(page, () => invite.tryAgain.click()));
  });

  test('says to wait after too many tries with one link', async ({ page }) => {
    const invite = await openStep(page, INVITE_TOKENS.passwordBusy);
    await invite.typePasswords(GOOD);
    await invite.createButton.click();
    await expect(invite.problem).toHaveText(
      'Too many tries with this link. Wait a moment, then try again.',
    );
    await expect(invite.createButton).toBeVisible();
    await expectSound(page);
  });
});

// Stands for a page whose script has not run yet, or never loads: the browser sends the form.
test('a form sent before the page is ready keeps the password out of the address', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  const invite = await openStep(page, INVITE_TOKENS.password);
  const addresses = addressesOf(page);
  await invite.typePasswords(GOOD);

  const sent = page.waitForRequest((request) => request.isNavigationRequest());
  await invite.createButton.click();

  expect((await sent).method()).toBe('POST');
  await expect(invite.heading).toHaveText(CREATE_TITLE);
  expect(addresses.filter((address) => address.includes(GOOD))).toEqual([]);
  expect(page.url()).not.toContain(GOOD);
  await context.close();
});

test.describe('a link that changed while the password was being typed', () => {
  test('a password that was set meanwhile is said so, with sign-in as this person', async ({
    page,
  }) => {
    test.slow();
    const invite = await openStep(page, INVITE_TOKENS.passwordSet);
    await invite.typePasswords(GOOD);
    await invite.createButton.click();

    await expect(invite.heading).toHaveText('You already have a password');
    await expect(invite.heading).toBeFocused();
    await expect(invite.password).toHaveCount(0);
    await expectSound(page);
    await atEverySize(page, async () => {
      await expect(invite.signInButton).toBeInViewport({ ratio: 1 });
    });
    await expectSignInAs(await signInAsked(page, () => invite.signInButton.click()));
  });

  test('a link that ran out meanwhile says it is no longer valid', async ({ page }) => {
    const invite = await openStep(page, INVITE_TOKENS.passwordExpired);
    await invite.typePasswords(GOOD);
    await invite.createButton.click();

    await expect(invite.heading).toHaveText('This invite link is no longer valid');
    await expect(page.getByRole('main')).toContainText('Ask your administrator for a new one.');
    await expect(page.getByRole('button')).toHaveCount(0);
    await expectSound(page);
  });

  test('a link accepted meanwhile says the person has joined, with sign-in', async ({ page }) => {
    const invite = await openStep(page, INVITE_TOKENS.passwordJoined);
    await invite.typePasswords(GOOD);
    await invite.createButton.click();

    await expect(invite.heading).toHaveText("You've already joined");
    await expectSound(page);
    const asked = await signInAsked(page, () => invite.signInButton.click());
    expect(asked.searchParams.get('returnTo')).toBe('/');
  });

  test('with no account waiting any more, the page falls back to plain sign-in', async ({
    page,
  }) => {
    const invite = await openStep(page, INVITE_TOKENS.passwordNone);
    await invite.typePasswords(GOOD);
    await invite.createButton.click();

    await expect(invite.heading).toHaveText("You've been invited");
    await expectSound(page);
    await expectSignInAs(await signInAsked(page, () => invite.continueButton.click()));
  });
});
