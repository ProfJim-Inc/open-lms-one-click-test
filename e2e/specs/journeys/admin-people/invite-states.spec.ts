import type { Locator } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { signInAsked } from '../../../helpers/sign-in-asked';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { INVITE_TOKENS } from '../../../mock-api/invite-tokens';
import { InvitePage } from '../../../pages/invite-page';

const PERSON = { email: 'mira.costa@example.org', landing: '/' };
const ACCOUNTS = [
  ['has its password', INVITE_TOKENS.ready],
  ['is not made by this install', INVITE_TOKENS.none],
] as const;

const middleOf = async (part: Locator): Promise<number> => {
  const box = await part.boundingBox();
  return box === null ? Number.NaN : box.x + box.width / 2;
};

test.describe('the page behind a link whose account needs no password here', () => {
  for (const [what, token] of ACCOUNTS) {
    test(`is the page as it was when the account ${what}`, async ({ page }) => {
      const invite = new InvitePage(page);
      await invite.openLink(token);

      await expect(invite.heading).toHaveText("You've been invited");
      await expect(page.getByRole('button')).toHaveCount(1);
      await expect(page.locator('input[type="password"]')).toHaveCount(0);
      await expectSound(page);
      const asked = await signInAsked(page, () => invite.continueButton.click());
      expect(asked.searchParams.get('returnTo')).toBe(PERSON.landing);
      expect(asked.searchParams.get('email')).toBe(PERSON.email);
    });
  }
});

test.describe('a link the person already came in through', () => {
  test('says they have joined, and the one button goes to sign-in', async ({ page, isMobile }) => {
    test.slow();
    const invite = new InvitePage(page);
    const response = await invite.openLink(INVITE_TOKENS.joined);
    expect(response?.status()).toBe(200);

    await expect(invite.heading).toHaveText("You've already joined");
    await expect(page.getByRole('main')).not.toContainText('Ask your administrator');
    await expect(page.getByRole('button')).toHaveCount(1);
    if (isMobile) {
      await expectTouchTarget(invite.signInButton, 'sign in');
    }
    await expectSound(page);
    await atEverySize(page, async () => {
      await expect(invite.signInButton).toBeInViewport({ ratio: 1 });
    });
    const asked = await signInAsked(page, () => invite.signInButton.click());
    expect(asked.searchParams.get('returnTo')).toBe('/');
    expect(asked.searchParams.has('email')).toBe(false);
  });

  test('works with JavaScript off', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    const invite = new InvitePage(page);
    await invite.openLink(INVITE_TOKENS.joined);
    await expect(invite.heading).toHaveText("You've already joined");
    const asked = await signInAsked(page, () => invite.signInButton.click());
    expect(asked.searchParams.get('returnTo')).toBe('/');
    await context.close();
  });
});

// Under this width the design system's phone layout applies.
const PHONE_BELOW = 560;
const THUMB = 48;
type ButtonOf = (invite: InvitePage) => Locator;

const expectMiddle = async (part: Locator, of: Locator): Promise<void> => {
  expect(Math.abs((await middleOf(part)) - (await middleOf(of)))).toBeLessThanOrEqual(1);
};

/** As wide as what holds it and a thumb tall on a phone; at its own width, in the middle, above that. */
async function expectButtonPlaced(button: Locator, phone: boolean): Promise<void> {
  const around = button.locator('xpath=..');
  const [box, room] = [await button.boundingBox(), await around.boundingBox()];
  expect(box).not.toBeNull();
  expect(room).not.toBeNull();
  await expectMiddle(button, around);
  if (phone) {
    expect(Math.abs((box?.width ?? 0) - (room?.width ?? 0))).toBeLessThanOrEqual(1);
    expect(box?.height).toBeGreaterThanOrEqual(THUMB);
  } else {
    expect(box?.width).toBeLessThan((room?.width ?? 0) - 1);
  }
}

test.describe('the invite card', () => {
  const STATES: readonly (readonly [string, string, ButtonOf | null])[] = [
    ['invited', INVITE_TOKENS.admin, (invite) => invite.continueButton],
    ['create your password', INVITE_TOKENS.password, (invite) => invite.createButton],
    ['already joined', INVITE_TOKENS.joined, (invite) => invite.signInButton],
    ['link not valid', INVITE_TOKENS.stale, null],
  ];

  for (const [state, token, buttonOf] of STATES) {
    test(`is centred from its icon to its one button: ${state}`, async ({ page }) => {
      test.slow();
      const invite = new InvitePage(page);
      await invite.openLink(token);
      const top = page.getByRole('main').locator('p').first().locator('..');

      await atEverySize(page, async () => {
        await expectMiddle(top.locator('svg'), top);
        await expectMiddle(top.locator('p'), top);
        for (const text of [top.locator('p'), invite.heading, invite.lead]) {
          await expect(text).toHaveCSS('text-align', 'center');
        }
        if (buttonOf) {
          const phone = (page.viewportSize()?.width ?? 0) < PHONE_BELOW;
          await expectButtonPlaced(buttonOf(invite), phone);
        }
      });
    });
  }

  test('keeps a label, a hint and a line about a field at the start of that field', async ({
    page,
  }) => {
    const invite = new InvitePage(page);
    await invite.openLink(INVITE_TOKENS.password);
    await invite.createButton.click();
    const field = await invite.password.boundingBox();
    const parts = [
      page.locator('label').first(),
      page.getByText('Use at least 8 characters.'),
      page.getByText('Enter a password.'),
    ];
    for (const part of parts) {
      await expect(part).not.toHaveCSS('text-align', 'center');
      const box = await part.boundingBox();
      expect((box?.x ?? 0) - (field?.x ?? 0)).toBeLessThan(40);
    }
  });
});
