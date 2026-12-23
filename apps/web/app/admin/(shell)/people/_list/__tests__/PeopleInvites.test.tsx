import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_FACTS } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { cancelInviteAction, resendInviteAction } from '../../_actions/invite-actions';
import * as C from '../../_copy/invites';
import type { InviteSetup } from '../../_invite/setup';
import type { ListState } from '../list-state';
import type { ListView, PersonRow } from '../load';
import { PeopleScreen } from '../PeopleScreen';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/admin/people',
}));
vi.mock('../../_actions/invite-actions', () => ({
  invitePeopleAction: vi.fn(),
  resendInviteAction: vi.fn(),
  cancelInviteAction: vi.fn(),
}));
vi.mock('../../../roles/_actions/actions', () => ({ findUnitsAction: vi.fn() }));

const resend = vi.mocked(resendInviteAction);
const cancel = vi.mocked(cancelInviteAction);

const FIRST: ListState = { q: null, status: null, role: null, after: null };
const SETUP: InviteSetup = { roles: [], teams: 'unknown', mailReady: true };
const LINK = 'https://lms.test/invite/one-time-part';
const ASHA: PersonRow = {
  id: '11111111-1111-4111-8111-111111111101',
  name: 'Asha Rao',
  email: 'asha.rao@example.org',
  status: 'active',
  roles: ['admin'],
  invitable: false,
  invite: null,
  ...NO_FACTS,
};
const BEN: PersonRow = {
  id: '11111111-1111-4111-8111-111111111102',
  name: null,
  email: 'ben.carter@example.org',
  status: 'invited',
  roles: [],
  invitable: true,
  invite: { text: 'Invited 3 days ago', exact: 'Sent 18 Dec 2026, 09:05 UTC', problem: false },
  ...NO_FACTS,
};
const OLD: PersonRow = {
  ...BEN,
  id: '11111111-1111-4111-8111-111111111103',
  email: 'cy.lee@example.org',
  invite: {
    text: C.INVITE_EXPIRED,
    exact: 'Sent 10 Dec 2026, 09:05 UTC. Link ran out 17 Dec 2026, 09:05 UTC.',
    problem: true,
  },
};
// Added by hand, or reactivated after a cancel: waiting to sign in with no invite.
const BARE: PersonRow = { ...BEN, id: '11111111-1111-4111-8111-111111111104', invite: null };

const view = (...people: PersonRow[]): ListView => ({
  kind: 'people',
  state: FIRST,
  people,
  next: null,
  recovered: false,
});
const show = (people: PersonRow[] = [ASHA, BEN], canInvite = true) =>
  renderInTheme(
    <PeopleScreen title="Your people" view={view(...people)} invite={canInvite ? SETUP : null} />,
  );
const table = () => within(screen.getByRole('table', { name: 'People' }));
const row = (name: RegExp) => within(table().getByRole('row', { name }));
const menu = (person: PersonRow) =>
  table().getByRole('button', { name: C.menuLabel(person.name ?? person.email) });
const pick = async (person: PersonRow, item: string) => {
  await userEvent.click(menu(person));
  await userEvent.click(await screen.findByRole('menuitem', { name: item }));
};
const confirm = () => within(screen.getByRole('alertdialog'));

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(cleanup);

describe('an invited person in the list', () => {
  it('says when the invite went out on one line, with the exact time behind it', () => {
    show();
    const when = row(/ben\.carter/).getByText('Invited 3 days ago');
    expect(when.getAttribute('title')).toBe(BEN.invite?.exact);
    expect(getComputedStyle(when).whiteSpace).toBe('nowrap');
  });

  it('says in words when the email failed, with a mark that is not colour alone', () => {
    const failed = {
      text: C.MAIL_ROW.failed,
      exact: 'The invite email could not be sent.',
      problem: true,
    };
    show([{ ...BEN, invite: failed }]);
    const when = row(/ben\.carter/).getByText(C.MAIL_ROW.failed);
    expect(when.querySelector('svg')).not.toBeNull();
    expect(row(/ben\.carter/).queryByText(/^Invited /)).toBeNull();
  });

  it('says so when the link ran out', () => {
    show([OLD]);
    const when = row(/cy\.lee/).getByText(C.INVITE_EXPIRED);
    expect(when.getAttribute('title')).toBe(OLD.invite?.exact);
  });

  it('has a menu to send the invite again or cancel it', async () => {
    show();
    await userEvent.click(menu(BEN));
    const items = (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
    expect(items).toEqual([C.RESEND_INVITE, C.CANCEL_INVITE]);
  });

  it('is called added, not invited, when they hold no invite', () => {
    show([ASHA, BARE]);
    expect(row(/ben\.carter/).getByText('Added')).toBeTruthy();
    expect(row(/ben\.carter/).getByText('No invite')).toBeTruthy();
    expect(table().queryByText(/^Invited/)).toBeNull();
    expect(row(/asha\.rao/).queryByText('No invite')).toBeNull();
  });

  it('offers a first invite to a person who waits to sign in with none', async () => {
    show([ASHA, BARE]);
    await userEvent.click(menu(BARE));
    const items = (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
    expect(items).toEqual([C.SEND_INVITE]);
  });

  it('changes nothing for a person who has signed in', () => {
    show([ASHA]);
    expect(table().queryByRole('button', { name: /^Invite actions/ })).toBeNull();
    expect(table().queryByText(/^Invited /)).toBeNull();
  });

  it('offers no menu on the row of someone the viewer may not change, and still says how their invite stands', () => {
    const above: PersonRow = { ...BEN, roles: ['it_admin'], invitable: false };
    show([ASHA, above, OLD]);
    expect(table().getAllByRole('button', { name: /^Invite actions/ })).toEqual([menu(OLD)]);
    expect(row(/ben\.carter/).getByText('Invited 3 days ago')).toBeTruthy();
    const cards = within(screen.getByRole('list', { name: 'People', hidden: true }));
    expect(cards.getAllByRole('button', { name: /^Invite actions/, hidden: true })).toHaveLength(1);
  });

  it('offers no menu to a person who may only read', () => {
    show([ASHA, BEN], false);
    expect(table().queryByRole('button', { name: /^Invite actions/ })).toBeNull();
    expect(row(/ben\.carter/).getByText('Invited 3 days ago')).toBeTruthy();
  });
});

describe('sending a first invite', () => {
  it('sends it and says so, without "again"', async () => {
    resend.mockResolvedValue({ kind: 'resent', mail: 'sent', link: null, nextResendAt: '' });
    show([BARE]);
    await pick(BARE, C.SEND_INVITE);
    expect(resend).toHaveBeenCalledWith(BARE.id);
    expect(await screen.findByText(C.firstSentCopy(BARE.email))).toBeTruthy();
  });

  it('gives the link to copy when no mail went out, with no word of an older link', async () => {
    resend.mockResolvedValue({
      kind: 'resent',
      mail: 'not_configured',
      link: LINK,
      nextResendAt: '',
    });
    show([BARE]);
    await pick(BARE, C.SEND_INVITE);
    const dialog = await screen.findByRole('dialog', { name: C.LINK_TITLE });
    expect(within(dialog).getByText(LINK)).toBeTruthy();
    expect(dialog.textContent).not.toContain('no longer works');
  });
});

describe('sending an invite again', () => {
  it('says the invite was sent again', async () => {
    resend.mockResolvedValue({ kind: 'resent', mail: 'sent', link: null, nextResendAt: '' });
    show();
    await pick(BEN, C.RESEND_INVITE);
    expect(resend).toHaveBeenCalledWith(BEN.id);
    expect(await screen.findByText(C.resentCopy(BEN.email))).toBeTruthy();
  });

  it.each([
    ['not_configured', C.LINK_BECAUSE.not_configured],
    ['failed', C.LINK_BECAUSE.failed],
  ] as const)('gives the new link to copy when no mail went out (%s)', async (mail, because) => {
    resend.mockResolvedValue({ kind: 'resent', mail, link: LINK, nextResendAt: '' });
    show();
    await pick(BEN, C.RESEND_INVITE);
    const dialog = within(await screen.findByRole('dialog', { name: C.LINK_TITLE }));
    expect(dialog.getByText(LINK)).toBeTruthy();
    expect(dialog.getByRole('button', { name: C.COPY_LINK })).toBeTruthy();
    expect(dialog.getByText(new RegExp(`^${because}`))).toBeTruthy();
    await userEvent.click(dialog.getByRole('button', { name: C.DONE }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says when another can be sent if it is too soon', async () => {
    resend.mockResolvedValue({ kind: 'wait', until: null });
    show();
    await pick(BEN, C.RESEND_INVITE);
    expect((await screen.findByRole('alert')).textContent).toBe(C.waitCopy(null));
  });

  it('says why when the person holds no invite any more', async () => {
    resend.mockResolvedValue({ kind: 'refused', reason: 'not_invited', requestId: null });
    show();
    await pick(BEN, C.RESEND_INVITE);
    expect((await screen.findByRole('alert')).textContent).toBe(C.INVITE_REFUSED.not_invited);
  });
});

describe('cancelling an invite', () => {
  it('asks first, in plain words, and does nothing on "Keep invite"', async () => {
    show();
    await pick(BEN, C.CANCEL_INVITE);
    expect(confirm().getByText(C.cancelTitle(BEN.email))).toBeTruthy();
    expect(confirm().getByText(C.CANCEL_MESSAGE)).toBeTruthy();
    // A cancelled person is deactivated: a new invite is refused until they are reactivated.
    expect(C.CANCEL_MESSAGE).toMatch(/reactivate them first, then send the invite/);
    expect(C.CANCEL_MESSAGE).not.toMatch(/invite them again later/);
    await userEvent.click(confirm().getByRole('button', { name: C.KEEP_INVITE }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(cancel).not.toHaveBeenCalled();
  });

  it('cancels once confirmed, and says so', async () => {
    cancel.mockResolvedValue({ kind: 'cancelled' });
    show();
    await pick(BEN, C.CANCEL_INVITE);
    await userEvent.click(confirm().getByRole('button', { name: C.CANCEL_INVITE }));
    expect(cancel).toHaveBeenCalledWith(BEN.id);
    expect(await screen.findByText(C.cancelledCopy(BEN.email))).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('says why when it was refused', async () => {
    cancel.mockResolvedValue({ kind: 'refused', reason: 'not_allowed', requestId: null });
    show();
    await pick(BEN, C.CANCEL_INVITE);
    await userEvent.click(confirm().getByRole('button', { name: C.CANCEL_INVITE }));
    expect((await screen.findByRole('alert')).textContent).toBe(C.INVITE_REFUSED.not_allowed);
  });
});

describe('where the keyboard focus is left', () => {
  // The notice is read out; its box is what takes the focus.
  const saidBox = (text: string) => screen.getByText(text).closest('[tabindex="-1"]');

  it('keeps the row menu in use while its invite is sent, so the focus stays on it', async () => {
    resend.mockReturnValue(new Promise(() => undefined));
    show();
    await pick(BEN, C.RESEND_INVITE);
    expect(menu(BEN)).toHaveProperty('disabled', false);
    expect(document.activeElement).toBe(menu(BEN));
  });

  it('offers nothing to choose in a menu while an invite is on its way', async () => {
    resend.mockReturnValue(new Promise(() => undefined));
    show([BEN, OLD]);
    await pick(BEN, C.RESEND_INVITE);
    await userEvent.click(menu(OLD));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.getAttribute('aria-disabled'))).toEqual(['true', 'true']);
  });

  it('goes back to the row menu when the link dialog is closed', async () => {
    resend.mockResolvedValue({ kind: 'resent', mail: 'failed', link: LINK, nextResendAt: '' });
    show();
    await pick(BEN, C.RESEND_INVITE);
    await screen.findByRole('dialog', { name: C.LINK_TITLE });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(menu(BEN));
  });

  it('goes back to the row menu on "Keep invite"', async () => {
    show();
    await pick(BEN, C.CANCEL_INVITE);
    await userEvent.click(confirm().getByRole('button', { name: C.KEEP_INVITE }));
    await waitFor(() => expect(document.activeElement).toBe(menu(BEN)));
  });

  it('goes to what was said once an invite is cancelled: its menu is about to go', async () => {
    cancel.mockResolvedValue({ kind: 'cancelled' });
    show();
    await pick(BEN, C.CANCEL_INVITE);
    await userEvent.click(confirm().getByRole('button', { name: C.CANCEL_INVITE }));
    await screen.findByText(C.cancelledCopy(BEN.email));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.activeElement).toBe(saidBox(C.cancelledCopy(BEN.email)));
  });

  it('stays on the row menu when cancelling was refused: the invite is still there', async () => {
    cancel.mockResolvedValue({ kind: 'refused', reason: 'failed', requestId: null });
    show();
    await pick(BEN, C.CANCEL_INVITE);
    await userEvent.click(confirm().getByRole('button', { name: C.CANCEL_INVITE }));
    await screen.findByRole('alert');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.activeElement).toBe(menu(BEN));
  });
});
