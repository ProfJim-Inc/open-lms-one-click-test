import type { Locator } from '@playwright/test';
import { expect, test } from '../../../fixtures/test';
import { controlOrgTree } from '../../../helpers/org-tree-api';
import { controlPeople, peopleRequests } from '../../../helpers/people-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { FIXTURES } from '../../../mock-api/people-data';
import { InvitePage } from '../../../pages/invite-page';
import { PeoplePage } from '../../../pages/people-page';

const ANA = 'ana.lindqvist@example.org';
const BO = 'bo.adeyemi@example.org';
const CY = 'cy.marchetti@example.org';
const THREE = `${ANA}\nBo Adeyemi <${BO}>; ${CY}`;
// People the mock API starts with (see mock-api/people-data.ts).
const DEACTIVATED = 'elena.petrova@example.org';
const NEVER_SIGNED_IN = 'ben.carter@example.org';
const SIGNED_IN = 'grace.mbeki@example.org';
const LINK = /\/invite\/mock-[\w-]+$/;
// Someone the mock API holds an invite for (see mock-api/people-data.ts).
const WAITING_NAME = 'Hana Tanaka';
const NO_WEB_ADDRESS =
  "This site's web address is not set, so no invite link can be made. Whoever runs the server has to set it.";

// The Emails box: two lines when it opens, six at most, in the design system's 24px lines.
const TWO_LINES_AT_MOST = 80;
const SIX_LINES_AT_MOST = 170;
const heightOf = async (box: Locator): Promise<number> => (await box.boundingBox())?.height ?? 0;

const NEEDS_ACCOUNT =
  "New people also need a sign-in account, unless your organisation's own sign-in already knows them.";
// True when anything in the dialog has more to show than fits it.
const scrollsInside = (dialog: Locator): Promise<boolean> =>
  dialog.evaluate((panel) =>
    [panel, ...panel.querySelectorAll('*')].some(
      (part) =>
        part.scrollHeight > part.clientHeight + 1 &&
        ['auto', 'scroll'].includes(getComputedStyle(part).overflowY),
    ),
  );

const sends = async (token: string, request: Parameters<typeof peopleRequests>[0]) =>
  (await peopleRequests(request, token)).filter((line) => line === 'POST /invites').length;

test.describe('inviting people', () => {
  test('an IT admin invites three people as creators, and the list shows them invited', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');
    await people.openList();

    await test.step('the button opens the dialog, starting in the emails field', async () => {
      await invite.openButton.click();
      await expect(invite.emails).toBeFocused();
      await expect(invite.role).toHaveText(/Learner/);
      await expectSound(page);
    });

    await test.step('every control is big enough for a thumb', async () => {
      if (!isMobile) {
        return;
      }
      await expectTouchTarget(invite.emails, 'emails');
      await expectTouchTarget(invite.role, 'role');
      await expectTouchTarget(invite.team, 'team');
      await expectTouchTarget(invite.send, 'send invites');
      await expectTouchTarget(invite.cancel, 'cancel');
    });

    await test.step('a pasted list is counted as it is typed, names and all', async () => {
      await invite.emails.fill(THREE);
      await expect(invite.dialog.getByText('3 addresses').first()).toBeVisible();
      await invite.role.click();
      await invite.option('Creator').click();
      await expect(invite.role).toHaveText(/Creator/);
      await expectSound(page);
    });

    await test.step('sending shows what happened to each address', async () => {
      await invite.send.click();
      await expect(invite.summary).toHaveText('3 invited');
      await expect(invite.results.getByText(NEEDS_ACCOUNT)).toBeVisible();
      expect(await scrollsInside(invite.results)).toBe(false);
      await expect(invite.done).toBeInViewport({ ratio: 1 });
      await expect(invite.summary).toBeFocused();
      for (const email of [ANA, BO, CY]) {
        await expect(invite.result(email)).toContainText('Invite sent');
      }
      await expectSound(page);
    });

    await test.step('Done closes it, and the list shows them invited', async () => {
      await invite.done.click();
      await expect(invite.results).toHaveCount(0);
      await people.search.fill(BO);
      await expect(people.people).toHaveCount(1);
      await expect(people.results).toContainText('Added');
      await expect(people.results).toContainText('Invited just now');
      await expect(people.results).toContainText('Creator');
      await expectSound(page);
    });
  });

  test('a deactivated person is told apart, with the way back that is true of them', async ({
    page,
    signInAs,
    request,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    // As another admin would: someone who never signed in is deactivated behind the page's back.
    const gone = { status: 'deactivated' } as const;
    await controlPeople(request, token, { op: 'edit', id: FIXTURES.invited, patch: gone });
    await people.openList();
    await invite.openButton.click();
    await invite.emails.fill(`${DEACTIVATED}, ${NEVER_SIGNED_IN}, ${SIGNED_IN}`);
    await invite.send.click();

    await expect(invite.summary).toHaveText('1 already a member, 2 deactivated');
    await expect(invite.result(DEACTIVATED)).toContainText('Deactivated');
    await expect(invite.result(DEACTIVATED)).toContainText(
      'Reactivating them restores their access, so no invite is needed.',
    );
    await expect(invite.result(NEVER_SIGNED_IN)).toContainText(
      'never signed in. Reactivate them first, then invite them.',
    );
    await expect(invite.result(DEACTIVATED).getByRole('button')).toHaveCount(0);
    await expect(invite.result(NEVER_SIGNED_IN).getByRole('button')).toHaveCount(0);
    await expect(invite.result(SIGNED_IN)).toContainText('Already a member');
    await expect(invite.result(SIGNED_IN)).not.toContainText('deactivated');
    await expect(invite.done).toBeInViewport({ ratio: 1 });
    if (isMobile) {
      await expectTouchTarget(invite.done, 'done');
    }
    await expectSound(page);
  });

  test('a deactivated person the viewer may not change: ask someone who can', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    // The deactivated person is an IT admin, who may do more than the admin looking.
    await signInAs('admin');
    await people.openList();
    await invite.openButton.click();
    await invite.emails.fill(DEACTIVATED);
    await invite.send.click();

    await expect(invite.summary).toHaveText('1 deactivated');
    await expect(invite.result(DEACTIVATED)).toContainText(
      'Ask someone who can change them to reactivate them.',
    );
    await expect(invite.result(DEACTIVATED)).not.toContainText('Reactivate them first');
    await expect(invite.result(DEACTIVATED)).not.toContainText('restores their access');
    await expect(invite.result(DEACTIVATED).getByRole('button')).toHaveCount(0);
    await expectSound(page);
  });

  test('with email not set up, every invite gives a link to copy', async ({
    page,
    context,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'mail', mode: 'not_configured' });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await people.openList();
    await invite.openButton.click();

    await test.step('the dialog says so before anything is sent', async () => {
      await expect(invite.dialog.getByText(/^Email configuration is not set up\./)).toBeVisible();
      await expectSound(page);
    });

    await test.step('the results say no email went out, and each line has its link', async () => {
      await invite.emails.fill(`${ANA}, ${BO}`);
      await invite.send.click();
      await expect(invite.summary).toHaveText('2 invited. No email was sent.');
      await expect(invite.results.getByText(NEEDS_ACCOUNT)).toBeVisible();
      expect(await scrollsInside(invite.results)).toBe(false);
      await expect(invite.done).toBeInViewport({ ratio: 1 });
      await expect(invite.result(ANA)).toContainText('Link to copy');
      await expect(invite.results.getByRole('button', { name: 'Copy link' })).toHaveCount(2);
      await expectSound(page);
    });

    await test.step('Copy puts that person’s link on the clipboard and says so', async () => {
      await invite.result(BO).getByRole('button', { name: 'Copy link' }).click();
      await expect(invite.result(BO).getByRole('status')).toHaveText('Copied');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(LINK);
    });

    await test.step('the list says they were not emailed', async () => {
      await invite.done.click();
      await people.search.fill(BO);
      // The list from before the search says it too, and is dimmed while the next one loads.
      await expect(people.main.getByText('1 person on this page')).toBeVisible();
      await expect(people.results).toContainText('Invite not emailed');
      await expectSound(page);
    });
  });

  test('an install that makes the sign-in accounts does not say new people need one', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'accounts', made: true });
    await people.openList();
    await invite.openButton.click();
    await invite.emails.fill(ANA);
    await invite.send.click();

    await expect(invite.summary).toHaveText('1 invited');
    await expect(invite.result(ANA)).toContainText('Invite sent');
    await expect(invite.results.getByText(NEEDS_ACCOUNT)).toHaveCount(0);
    await expectSound(page);
  });

  test('what cannot be sent is said before it is sent', async ({ page, signInAs, request }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await people.openList();
    await invite.openButton.click();

    await test.step('the Emails box opens small', async () => {
      expect(await heightOf(invite.emails)).toBeLessThan(TWO_LINES_AT_MOST);
    });

    await test.step('half an address is not called wrong until the typing rests', async () => {
      const wrong = invite.dialog.getByText('None of these is a valid email address.');
      await page.clock.install();
      await page.clock.pauseAt(Date.now() + 60_000);
      await invite.emails.pressSequentially('bo.adeyemi@exam');
      await expect(invite.send).toBeDisabled();
      await expect(wrong).toHaveCount(0);
      await page.clock.resume();
      await expect(wrong).toBeVisible();
    });

    await test.step('nothing that is an address: the reason shows and Send is off', async () => {
      await invite.emails.fill('ana.lindqvist, bo@, example.org');
      await expect(
        invite.dialog.getByText('None of these is a valid email address.'),
      ).toBeVisible();
      await expect(invite.send).toBeDisabled();
      await expectSound(page);
    });

    await test.step('one more than a hundred: it says how many to remove', async () => {
      const many = Array.from({ length: 101 }, (_unused, index) => `p${index}@example.org`);
      await invite.emails.fill(many.join('\n'));
      await expect(
        invite.dialog.getByText(/up to 100 people at a time\. Remove 1\./),
      ).toBeVisible();
      await expect(invite.send).toBeDisabled();
      expect(await sends(token, request)).toBe(0);
    });

    await test.step('a long list scrolls inside the box, and the buttons stay in view', async () => {
      expect(await heightOf(invite.emails)).toBeLessThanOrEqual(SIX_LINES_AT_MOST);
      const scrolls = await invite.emails.evaluate((box) => box.scrollHeight > box.clientHeight);
      expect(scrolls).toBe(true);
      await expect(invite.send).toBeInViewport({ ratio: 1 });
      await expect(invite.cancel).toBeInViewport({ ratio: 1 });
      await expectSound(page);
    });

    await test.step('a slip among good addresses is named, and gets its own result', async () => {
      await invite.emails.fill(`${ANA}\nnot-an-address\naiko.eze@example.org`);
      await expect(
        invite.dialog.getByText(/1 is not a valid address.*not-an-address/),
      ).toBeVisible();
      await invite.send.click();
      await expect(invite.summary).toHaveText('1 invited, 1 already a member, 1 not valid');
      await expect(invite.result('not-an-address')).toContainText('Not a valid address');
      await expect(invite.result('aiko.eze@example.org')).toContainText('Already a member');
      await expectSound(page);
    });
  });

  test('a send the server refuses keeps what was typed', async ({ page, signInAs, request }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await people.openList();
    await invite.openButton.click();
    await invite.emails.fill(THREE);
    await controlPeople(request, token, { op: 'fail', mode: 'forbidden' });
    await invite.send.click();
    await expect(invite.dialog.getByRole('alert')).toContainText('You do not have permission');
    await expect(invite.emails).toHaveValue(THREE);
    await expectSound(page);

    await test.step('and goes through once it is allowed again', async () => {
      await controlPeople(request, token, { op: 'fail', mode: null });
      await invite.send.click();
      await expect(invite.summary).toHaveText('3 invited');
    });
  });

  test('a site that was never told its web address says so, and who sets it', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'web', known: false });

    await test.step('on a send, which keeps what was typed', async () => {
      await people.openList();
      await invite.openButton.click();
      await invite.emails.fill(THREE);
      await invite.send.click();
      await expect(invite.dialog.getByRole('alert')).toHaveText(NO_WEB_ADDRESS);
      await expect(invite.emails).toHaveValue(THREE);
      await expectSound(page);
      await invite.cancel.click();
    });

    await test.step('on a send again, where the invite stays as it was', async () => {
      await people.openList('?status=invited');
      await invite.menu(WAITING_NAME).click();
      await invite.menuItem('Resend invite').click();
      await expect(invite.refused).toHaveText(NO_WEB_ADDRESS);
      await expectSound(page);
    });
  });

  test('an organisation with no teams is told where to add them', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await controlOrgTree(request, token, { op: 'clear' });
    await people.openList();
    await invite.openButton.click();
    await expect(invite.team).toHaveCount(0);
    await expect(invite.dialog.getByText('You can add teams later in Teams.')).toBeVisible();
    await expectSound(page);
  });

  test('a manager, who may not invite, is offered neither button', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    await signInAs('manager');
    await people.openList();
    await expect(new InvitePage(page).openButton).toHaveCount(0);
  });

  test('a manager over one team, who only reads their people, is offered no way to invite', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('unit-manager');
    await people.openList('?status=invited');
    await expect(people.people).not.toHaveCount(0);
    await expect(invite.openButton).toHaveCount(0);
    await expect(invite.menus).toHaveCount(0);
  });
});
