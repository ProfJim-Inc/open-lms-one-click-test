import type { Person, Role } from '@open-lms/contracts';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson, held } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { cancelInviteAction, resendInviteAction } from '../../_actions/invite-actions';
import * as C from '../../_copy/invites';
import { PersonScreen } from '../PersonScreen';
import type { Viewer } from '../rules';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/actions', () => ({ changePersonAction: vi.fn() }));
vi.mock('../../_actions/invite-actions', () => ({
  resendInviteAction: vi.fn(),
  cancelInviteAction: vi.fn(),
}));

const resend = vi.mocked(resendInviteAction);
const cancel = vi.mocked(cancelInviteAction);

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number): string => new Date(Date.now() + days * DAY).toISOString();
const LINK = 'https://lms.test/invite/one-time-part';
const viewerWith = (...roles: Role[]): Viewer => {
  const me = personWith(...roles);
  return { id: me.id, permissions: me.permissions };
};
const ADMIN = viewerWith('admin');
const MANAGER = viewerWith('manager');
const invitedPerson = (changes: Partial<Person> = {}): Person =>
  aPerson({
    status: 'invited',
    hasSignedIn: false,
    invite: { sentAt: at(-3), expiresAt: at(4), sendCount: 1, mail: 'sent' },
    ...changes,
  });
const show = (person: Person, viewer: Viewer = ADMIN) =>
  renderInTheme(<PersonScreen view={{ kind: 'person', person }} viewer={viewer} added={false} />);
const section = () => within(screen.getByRole('region', { name: C.INVITE_SECTION }));
const button = (name: string) => section().getByRole('button', { name });
const confirm = () => within(screen.getByRole('alertdialog'));

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(cleanup);

describe('the invite of a person who has not signed in', () => {
  it('says when it went out and until when its link works', async () => {
    show(invitedPerson());
    expect(await section().findByText(/3 days ago/)).toBeTruthy();
    expect(section().getByText(C.SENT_LABEL)).toBeTruthy();
    expect(section().getByText(C.WORKS_UNTIL)).toBeTruthy();
    expect(section().queryByText(C.EXPIRED_HELP)).toBeNull();
  });

  it('says so when the link ran out, and what to do', async () => {
    const invite = { sentAt: at(-9), expiresAt: at(-2), sendCount: 1, mail: 'sent' as const };
    show(invitedPerson({ invite }));
    expect(await section().findByText(C.LINK_EXPIRED)).toBeTruthy();
    expect(section().getByText(C.EXPIRED_HELP)).toBeTruthy();
  });

  it.each(['failed', 'not_configured'] as const)(
    'says in words that no email went out (%s), and not that it was sent',
    (mail) => {
      const invite = { sentAt: at(-3), expiresAt: at(4), sendCount: 1, mail };
      show(invitedPerson({ invite }));
      expect(section().getByText(C.MAIL_LINE[mail])).toBeTruthy();
      expect(section().getByText(new RegExp(C.MAIL_HELP[mail]))).toBeTruthy();
      expect(section().getByText(C.LINK_MADE)).toBeTruthy();
      expect(section().queryByText(C.SENT_LABEL)).toBeNull();
    },
  );

  it('offers to send it again or cancel it', () => {
    show(invitedPerson());
    expect(button(C.RESEND_INVITE)).toBeTruthy();
    expect(button(C.CANCEL_INVITE)).toBeTruthy();
  });

  it('only shows it to a person who may not change people', () => {
    show(invitedPerson(), MANAGER);
    expect(section().getByText(C.SENT_LABEL)).toBeTruthy();
    expect(section().queryByRole('button')).toBeNull();
  });

  it('offers no buttons for a person who may do more than the viewer, as on their row', () => {
    show(invitedPerson({ roles: [held('it_admin')] }));
    expect(section().getByText(C.SENT_LABEL)).toBeTruthy();
    expect(section().queryByRole('button')).toBeNull();
  });

  describe('for a viewer with no button to send it again', () => {
    const SEND_AGAIN = /Send the invite again/;

    it.each(['failed', 'not_configured'] as const)(
      'says no email went out (%s), and not to send it again',
      (mail) => {
        const invite = { sentAt: at(-3), expiresAt: at(4), sendCount: 1, mail };
        show(invitedPerson({ invite, roles: [held('it_admin')] }));
        expect(section().getByText(C.MAIL_LINE[mail])).toBeTruthy();
        expect(section().getByText(C.MAIL_ABOUT[mail])).toBeTruthy();
        expect(section().queryByText(SEND_AGAIN)).toBeNull();
      },
    );

    it('says the link ran out, and not to send it again', async () => {
      const invite = { sentAt: at(-9), expiresAt: at(-2), sendCount: 1, mail: 'sent' as const };
      show(invitedPerson({ invite }), MANAGER);
      expect(await section().findByText(C.LINK_EXPIRED)).toBeTruthy();
      expect(section().queryByText(SEND_AGAIN)).toBeNull();
    });
  });

  it('offers a first invite to a person who waits to sign in with none', async () => {
    resend.mockResolvedValue({ kind: 'resent', mail: 'sent', link: null, nextResendAt: '' });
    const person = aPerson({ status: 'invited', hasSignedIn: false });
    show(person);
    expect(section().getByText(C.NOT_INVITED_YET)).toBeTruthy();
    expect(section().queryByRole('button', { name: C.CANCEL_INVITE })).toBeNull();
    await userEvent.click(button(C.SEND_INVITE));
    expect(resend).toHaveBeenCalledWith(person.id);
    expect(await screen.findByText(C.firstSentCopy(person.email))).toBeTruthy();
  });

  it.each([
    ['an active person', aPerson()],
    ['a deactivated person', aPerson({ status: 'deactivated', hasSignedIn: false })],
  ])('is not shown for %s', (_who, person) => {
    show(person);
    expect(screen.queryByRole('region', { name: C.INVITE_SECTION })).toBeNull();
  });
});

describe('sending it again from the page', () => {
  it('says the invite was sent again', async () => {
    resend.mockResolvedValue({ kind: 'resent', mail: 'sent', link: null, nextResendAt: '' });
    const person = invitedPerson();
    show(person);
    await userEvent.click(button(C.RESEND_INVITE));
    expect(resend).toHaveBeenCalledWith(person.id);
    expect(await screen.findByText(C.resentCopy(person.email))).toBeTruthy();
  });

  it('gives the new link to copy when no mail went out', async () => {
    resend.mockResolvedValue({
      kind: 'resent',
      mail: 'not_configured',
      link: LINK,
      nextResendAt: '',
    });
    show(invitedPerson());
    await userEvent.click(button(C.RESEND_INVITE));
    const dialog = within(await screen.findByRole('dialog', { name: C.LINK_TITLE }));
    expect(dialog.getByText(LINK)).toBeTruthy();
    expect(dialog.getByRole('button', { name: C.COPY_LINK })).toBeTruthy();
  });

  it('keeps no minute of its own: after a mail that failed it is sent again at once', async () => {
    // As the API answers now: no wait is asked for after a mail that did not go out.
    const failed = { kind: 'resent', mail: 'failed', link: LINK } as const;
    resend.mockImplementation(async () => ({ ...failed, nextResendAt: new Date().toISOString() }));
    show(invitedPerson());
    await userEvent.click(button(C.RESEND_INVITE));
    const dialog = within(await screen.findByRole('dialog', { name: C.LINK_TITLE }));
    await userEvent.click(dialog.getByRole('button', { name: C.DONE }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(button(C.RESEND_INVITE)).toHaveProperty('disabled', false);
    expect(screen.queryByText(/less than a minute ago/)).toBeNull();
    await userEvent.click(button(C.RESEND_INVITE));
    expect(resend).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('dialog', { name: C.LINK_TITLE })).toBeTruthy();
    expect(screen.queryByText(/less than a minute ago/)).toBeNull();
  });

  it('says when another can be sent if it is too soon', async () => {
    resend.mockResolvedValue({ kind: 'wait', until: null });
    show(invitedPerson());
    await userEvent.click(button(C.RESEND_INVITE));
    expect((await screen.findByRole('alert')).textContent).toBe(C.waitCopy(null));
  });
});

describe('cancelling it from the page', () => {
  it('asks first, then cancels and says so', async () => {
    cancel.mockResolvedValue({ kind: 'cancelled' });
    const person = invitedPerson();
    show(person);
    await userEvent.click(button(C.CANCEL_INVITE));
    expect(confirm().getByText(C.CANCEL_MESSAGE)).toBeTruthy();
    await userEvent.click(confirm().getByRole('button', { name: C.CANCEL_INVITE }));
    expect(cancel).toHaveBeenCalledWith(person.id);
    expect(await screen.findByText(C.cancelledCopy(person.email))).toBeTruthy();
  });

  it('does nothing on "Keep invite"', async () => {
    show(invitedPerson());
    await userEvent.click(button(C.CANCEL_INVITE));
    await userEvent.click(confirm().getByRole('button', { name: C.KEEP_INVITE }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(cancel).not.toHaveBeenCalled();
  });

  it('leaves the focus on what was said once it is cancelled: the card and its buttons are about to go', async () => {
    cancel.mockResolvedValue({ kind: 'cancelled' });
    const person = invitedPerson();
    show(person);
    await userEvent.click(button(C.CANCEL_INVITE));
    await userEvent.click(confirm().getByRole('button', { name: C.CANCEL_INVITE }));
    const said = await screen.findByText(C.cancelledCopy(person.email));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.activeElement).toBe(said.closest('[tabindex="-1"]'));
  });

  it('gives the focus back to the button on "Keep invite"', async () => {
    show(invitedPerson());
    await userEvent.click(button(C.CANCEL_INVITE));
    await userEvent.click(confirm().getByRole('button', { name: C.KEEP_INVITE }));
    await waitFor(() => expect(document.activeElement).toBe(button(C.CANCEL_INVITE)));
  });
});
