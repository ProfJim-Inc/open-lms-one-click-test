import { expect, test } from '../../../fixtures/test';
import { atEverySize } from '../../../helpers/every-size';
import { controlPeople } from '../../../helpers/people-api';
import { signInAsked } from '../../../helpers/sign-in-asked';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { INVITE_TOKENS } from '../../../mock-api/invite-tokens';
import { InvitePage } from '../../../pages/invite-page';
import { PeoplePage } from '../../../pages/people-page';

const HTTP_OK = 200;
const ADMIN = { email: 'tomas.reyes@example.org', landing: '/admin' };
const LEARNER = { email: 'noor.halim@example.org', landing: '/' };
const ORGANISATION = 'Harbour Training';
// Holds an invite in the mock API whose email was never sent (see mock-api/people-data.ts).
const INVITEE = { name: 'Ivo Silva' };
const LINK = /\/invite\/mock-[\w-]+$/;

test.describe('the page behind an invite link', () => {
  test('tells a person who is not signed in what they are invited to, then goes on to sign-in', async ({
    page,
    isMobile,
  }) => {
    const invite = new InvitePage(page);
    const response = await invite.openLink(INVITE_TOKENS.admin);
    expect(response?.status()).toBe(HTTP_OK);

    await test.step('who is invited into what', async () => {
      await expect(invite.heading).toHaveText("You've been invited");
      await expect(page.getByRole('main')).toContainText(ORGANISATION);
      await expect(page.getByRole('main')).toContainText(ADMIN.email);
      await expect(page.getByRole('button')).toHaveCount(1);
      if (isMobile) {
        await expectTouchTarget(invite.continueButton, 'continue');
      }
      await expectSound(page);
    });

    await test.step('fits every size', async () => {
      await atEverySize(page, async () => {
        await expect(invite.continueButton).toBeInViewport();
      });
    });

    await test.step('the one button asks to sign in, for the admin area, as this person', async () => {
      const asked = await signInAsked(page, () => invite.continueButton.click());
      expect(asked.searchParams.get('returnTo')).toBe(ADMIN.landing);
      expect(asked.searchParams.get('email')).toBe(ADMIN.email);
    });
  });

  test('sends a learner on to their own courses', async ({ page }) => {
    const invite = new InvitePage(page);
    await invite.openLink(INVITE_TOKENS.learner);
    const asked = await signInAsked(page, () => invite.continueButton.click());
    expect(asked.searchParams.get('returnTo')).toBe(LEARNER.landing);
    expect(asked.searchParams.get('email')).toBe(LEARNER.email);
  });

  test('works with JavaScript off', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    const invite = new InvitePage(page);
    await invite.openLink(INVITE_TOKENS.admin);
    await expect(invite.heading).toHaveText("You've been invited");
    const asked = await signInAsked(page, () => invite.continueButton.click());
    expect(asked.searchParams.get('returnTo')).toBe(ADMIN.landing);
    expect(asked.searchParams.get('email')).toBe(ADMIN.email);
    await context.close();
  });

  test('says one thing for a link that no longer works, and what to do', async ({ page }) => {
    const invite = new InvitePage(page);
    const response = await invite.openLink(INVITE_TOKENS.stale);
    expect(response?.status()).toBe(HTTP_OK);
    await expect(invite.heading).toHaveText('This invite link is no longer valid');
    await expect(page.getByRole('main')).toContainText('Ask your administrator for a new one.');
    await expect(page.getByRole('button')).toHaveCount(0);
    await expectSound(page);
    await atEverySize(page, async () => {
      await expect(invite.heading).toBeInViewport();
    });
  });

  test('a link an admin has just made opens, and stops once the invite is cancelled', async ({
    page,
    browser,
    baseURL,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const admin = new InvitePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'mail', mode: 'not_configured' });
    await people.openList('?status=invited');
    await admin.menu(INVITEE.name).click();
    await admin.menuItem('Resend invite').click();
    const link = await admin.linkDialog.getByText(LINK).innerText();
    await admin.linkDialog.getByRole('button', { name: 'Done' }).click();

    // The person it is for: another browser, signed in as nobody.
    const theirs = await browser.newContext({ baseURL });
    const invited = new InvitePage(await theirs.newPage());
    const path = new URL(link).pathname;

    await test.step('it opens for the person it was made for', async () => {
      await invited.openLink(path.replace('/invite/', ''));
      await expect(invited.heading).toHaveText("You've been invited");
      await expect(invited.continueButton).toBeVisible();
    });

    await test.step('once the admin cancels the invite, it no longer works', async () => {
      await admin.menu(INVITEE.name).click();
      await admin.menuItem('Cancel invite').click();
      await admin.question.getByRole('button', { name: 'Cancel invite' }).click();
      await expect(admin.said).toContainText('cancelled');
      await invited.openLink(path.replace('/invite/', ''));
      await expect(invited.heading).toHaveText('This invite link is no longer valid');
    });
    await theirs.close();
  });
});
