import { expect, test } from '../../../fixtures/test';
import { controlPeople } from '../../../helpers/people-api';
import { expectSound } from '../../../helpers/sound';
import { expectTouchTarget } from '../../../helpers/targets';
import { FIXTURES, INVITE_FIXTURES } from '../../../mock-api/people-data';
import { InvitePage } from '../../../pages/invite-page';
import { PeoplePage } from '../../../pages/people-page';

// Who holds which invite in the mock API (see mock-api/people-data.ts).
const SENT = { name: 'Hana Tanaka', email: 'hana.tanaka@example.org' };
const MAIL_FAILED = { name: 'Bruno Silva', email: 'bruno.silva@example.org' };
const LINK_ONLY = { name: 'Ivo Silva', email: 'ivo.silva@example.org' };
const EXPIRED = { name: 'Chidi Eze' };
const NEVER_INVITED = { name: 'Ben Carter', email: 'ben.carter@example.org' };
const WAITING = '?status=invited';
const LINK = /\/invite\/mock-[\w-]+$/;

test.describe('an invite that is out', () => {
  test('the list says how each invite stands, in words', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    await signInAs('it-admin');
    await people.openList(WAITING);
    await expect(people.results).toContainText('Invited yesterday');
    await expect(people.results).toContainText('Invite email failed');
    await expect(people.results).toContainText('Invite not emailed');
    await expect(people.results).toContainText('Invite expired');
    await expectSound(page);
  });

  test('is sent again from its row, and not twice within a minute', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');
    await people.openList(WAITING);

    await test.step('the row menu offers to send it again or cancel it', async () => {
      if (isMobile) {
        await expectTouchTarget(invite.menu(SENT.name), 'invite actions');
      }
      await invite.menu(SENT.name).click();
      await expect(invite.menuItem('Resend invite')).toBeVisible();
      await expect(invite.menuItem('Cancel invite')).toBeVisible();
      await expect(invite.menuItem('Send invite')).toHaveCount(0);
      await expectSound(page);
    });

    await test.step('Resend says it went, and the row shows the new time', async () => {
      await invite.menuItem('Resend invite').click();
      await expect(invite.said).toHaveText(`Invite sent again to ${SENT.email}.`);
      await people.search.fill(SENT.email);
      await expect(page).toHaveURL(/q=/);
      await expect(people.results).toContainText('Invited just now');
      await expectSound(page);
    });

    await test.step('a second one straight after is held back, with the time to wait until', async () => {
      await invite.menu(SENT.name).click();
      await invite.menuItem('Resend invite').click();
      await expect(invite.refused).toContainText('An invite was sent less than a minute ago.');
      await expectSound(page);
    });
  });

  test('whose email failed gives a link to pass on when it fails again', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'mail', mode: 'failed' });
    await people.openList(WAITING);
    await invite.menu(MAIL_FAILED.name).click();
    await invite.menuItem('Resend invite').click();
    await expect(invite.linkDialog).toContainText('The email could not be sent.');
    await expect(invite.linkDialog).toContainText(MAIL_FAILED.email);
    await expect(invite.linkDialog.getByText(LINK)).toBeVisible();
    await expectSound(page);
    await invite.linkDialog.getByRole('button', { name: 'Done' }).click();
    await expect(invite.linkDialog).toHaveCount(0);

    await test.step('and can be sent again at once from their page, with no minute to wait', async () => {
      await people.openPerson(INVITE_FIXTURES.mailFailed);
      await invite.card.getByRole('button', { name: 'Resend invite' }).click();
      await expect(invite.linkDialog.getByText(LINK)).toBeVisible();
      await expect(page.getByText(/less than a minute ago/)).toHaveCount(0);
    });
  });

  test('that was only a link to copy, with email not set up, gives a new link at once', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'mail', mode: 'not_configured' });
    await people.openPerson(INVITE_FIXTURES.linkOnly);
    const resend = invite.card.getByRole('button', { name: 'Resend invite' });
    const shown = invite.linkDialog.getByText(LINK);

    await resend.click();
    const first = await shown.innerText();
    await invite.linkDialog.getByRole('button', { name: 'Done' }).click();
    await expect(invite.linkDialog).toHaveCount(0);

    await resend.click();
    await expect(shown).toBeVisible();
    expect(await shown.innerText()).not.toBe(first);
    await expect(page.getByText(/less than a minute ago/)).toHaveCount(0);
    await expectSound(page);
  });

  test('is cancelled only after the admin is asked', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');
    await people.openList(WAITING);
    const keep = invite.question.getByRole('button', { name: 'Keep invite' });
    const cancel = invite.question.getByRole('button', { name: 'Cancel invite' });

    await test.step('the question says what cancelling does', async () => {
      await invite.menu(LINK_ONLY.name).click();
      await invite.menuItem('Cancel invite').click();
      await expect(invite.question).toContainText(`Cancel the invite for ${LINK_ONLY.name}?`);
      await expect(invite.question).toContainText('their account is deactivated');
      await expectSound(page);
    });

    await test.step('"Keep invite" changes nothing', async () => {
      await keep.click();
      await expect(invite.question).toHaveCount(0);
      await expect(invite.menu(LINK_ONLY.name)).toBeVisible();
    });

    await test.step('"Cancel invite" takes them off the waiting list and says so', async () => {
      await invite.menu(LINK_ONLY.name).click();
      await invite.menuItem('Cancel invite').click();
      await cancel.click();
      await expect(invite.said).toHaveText(`Invite for ${LINK_ONLY.email} cancelled.`);
      await expect(invite.menu(LINK_ONLY.name)).toHaveCount(0);
      await expectSound(page);
    });
  });

  test('is first sent from the row of a person who was added by hand', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');
    await people.openList(WAITING);
    await invite.menu(NEVER_INVITED.name).click();
    await expect(invite.menuItem('Send invite')).toBeVisible();
    await expect(invite.menuItem('Cancel invite')).toHaveCount(0);
    await invite.menuItem('Send invite').click();
    await expect(invite.said).toHaveText(`Invite sent to ${NEVER_INVITED.email}.`);
    await expectSound(page);
  });
});

test.describe('the keyboard focus after an invite action', () => {
  test('goes back to the row menu when the link dialog is closed with Escape', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('it-admin');
    await controlPeople(request, token, { op: 'mail', mode: 'not_configured' });
    await people.openList(WAITING);
    await invite.menu(LINK_ONLY.name).click();
    await invite.menuItem('Resend invite').click();
    await expect(invite.linkDialog.getByText(LINK)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(invite.linkDialog).toHaveCount(0);
    await expect(invite.menu(LINK_ONLY.name)).toBeFocused();
  });

  test('goes back to the row menu on "Keep invite", and to what was said once it is cancelled', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');
    await people.openList(WAITING);

    await invite.menu(SENT.name).click();
    await invite.menuItem('Cancel invite').click();
    await invite.question.getByRole('button', { name: 'Keep invite' }).click();
    await expect(invite.question).toHaveCount(0);
    await expect(invite.menu(SENT.name)).toBeFocused();

    await invite.menu(SENT.name).click();
    await invite.menuItem('Cancel invite').click();
    await invite.question.getByRole('button', { name: 'Cancel invite' }).click();
    await expect(invite.said).toHaveText(`Invite for ${SENT.email} cancelled.`);
    await expect(invite.question).toHaveCount(0);
    await expect(invite.menu(SENT.name)).toHaveCount(0);
    await expect(invite.saidBox).toBeFocused();
    await expectSound(page);
  });

  test('stays on the page, at what was said, once an invite is cancelled from the person’s page', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');
    await people.openPerson(INVITE_FIXTURES.sent);
    await invite.card.getByRole('button', { name: 'Cancel invite' }).click();
    await invite.question.getByRole('button', { name: 'Cancel invite' }).click();
    await expect(invite.said).toHaveText(`Invite for ${SENT.email} cancelled.`);
    await expect(invite.question).toHaveCount(0);
    await expect(invite.card).toHaveCount(0);
    await expect(invite.saidBox).toBeFocused();
    await expectSound(page);
  });
});

test.describe('the invite of someone who may do more than the admin looking', () => {
  // As another admin would: the person waiting is made an IT admin behind the page's back.
  const IT_ADMIN = { roles: [{ role: 'it_admin', sources: ['manual'] }] };

  test('has no menu on their row, though the row still says how it stands', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('admin');
    await controlPeople(request, token, { op: 'edit', id: INVITE_FIXTURES.sent, patch: IT_ADMIN });
    await people.openList(WAITING);
    await expect(people.person(SENT.name)).toBeVisible();
    await expect(people.results).toContainText('Invited yesterday');
    await expect(invite.menu(SENT.name)).toHaveCount(0);
    await expect(invite.menu(MAIL_FAILED.name)).toBeVisible();
    await expectSound(page);
  });

  test('has no buttons on their page, and no line that says to send it again', async ({
    page,
    signInAs,
    request,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    const token = await signInAs('admin');
    const id = INVITE_FIXTURES.linkOnly;
    await controlPeople(request, token, { op: 'edit', id, patch: IT_ADMIN });
    await people.openPerson(id);
    await expect(invite.card).toContainText('Not emailed');
    await expect(invite.card).toContainText('so no invite was emailed.');
    await expect(invite.card.getByRole('button')).toHaveCount(0);
    await expect(invite.card).not.toContainText('Send the invite again');
    await expectSound(page);
  });
});

test.describe('the invite on a person’s page', () => {
  test('says when it went out and until when its link works, and can be sent again', async ({
    page,
    signInAs,
    isMobile,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');
    await people.openPerson(INVITE_FIXTURES.sent);
    const resend = invite.card.getByRole('button', { name: 'Resend invite' });
    await expect(invite.card).toContainText('Sent');
    await expect(invite.card).toContainText('Link works until');
    if (isMobile) {
      await expectTouchTarget(resend, 'resend invite');
      await expectTouchTarget(invite.card.getByRole('button', { name: 'Cancel invite' }), 'cancel');
    }
    await expectSound(page);
    await resend.click();
    await expect(invite.said).toHaveText(`Invite sent again to ${SENT.email}.`);
    await expectSound(page);
  });

  test('says in words when no email went out, or the link ran out', async ({ page, signInAs }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');

    await people.openPerson(INVITE_FIXTURES.mailFailed);
    await expect(invite.card).toContainText('Email failed');
    await expect(invite.card).toContainText('Send the invite again to try the email once more.');
    await expectSound(page);

    await people.openPerson(INVITE_FIXTURES.linkOnly);
    await expect(invite.card).toContainText('Not emailed');
    await expectSound(page);

    await people.openPerson(INVITE_FIXTURES.expired);
    await expect(people.heading(EXPIRED.name)).toBeVisible();
    await expect(invite.card).toContainText('Link expired');
    await expectSound(page);
  });

  test('offers a first invite to a person who has none, and no cancel', async ({
    page,
    signInAs,
  }) => {
    const people = new PeoplePage(page);
    const invite = new InvitePage(page);
    await signInAs('it-admin');
    await people.openPerson(FIXTURES.invited);
    await expect(invite.card).toContainText('This person has no invite.');
    await expect(invite.card.getByRole('button', { name: 'Cancel invite' })).toHaveCount(0);
    await invite.card.getByRole('button', { name: 'Send invite' }).click();
    await expect(invite.said).toHaveText(`Invite sent to ${NEVER_INVITED.email}.`);
    await expect(invite.card).toContainText('Link works until');
    await expectSound(page);
  });
});
