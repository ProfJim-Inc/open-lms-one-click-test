import type { InviteResult } from '@open-lms/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSON_ID } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { findUnitsAction } from '../../../roles/_actions/actions';
import { invitePeopleAction, resendInviteAction } from '../../_actions/invite-actions';
import type { SendResult } from '../../_actions/invites';
import * as C from '../../_copy/invites';
import { giveRoleMessage } from '../../_copy/roles';
import { InviteButton } from '../InviteDialog';
import type { InviteSetup } from '../setup';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/invite-actions', () => ({
  invitePeopleAction: vi.fn(),
  resendInviteAction: vi.fn(),
}));
vi.mock('../../../roles/_actions/actions', () => ({ findUnitsAction: vi.fn() }));

const invite = vi.mocked(invitePeopleAction);
const resend = vi.mocked(resendInviteAction);
const findUnits = vi.mocked(findUnitsAction);

const UNIT = {
  id: '33333333-3333-4333-8333-000000000001',
  name: 'Sales',
  kind: 'team',
  path: '',
} as const;
const LINK = 'https://lms.test/invite/one-time-part';
// The team picker opens from a button named by its label and what is chosen.
const TEAM = /^Team \(optional\)/;
const CODE_NOTE = /one-time code/;
const SETUP: InviteSetup = { roles: ['manager', 'author'], teams: 'some', mailReady: true };
const invited = (email: string, changes: Partial<InviteResult> = {}): InviteResult => ({
  email,
  outcome: 'invited',
  personId: PERSON_ID,
  mail: 'sent',
  ...changes,
});
const sent = (...results: InviteResult[]): SendResult => ({ kind: 'sent', results });

const open = async (setup: Partial<InviteSetup> = {}) => {
  renderInTheme(<InviteButton setup={{ ...SETUP, ...setup }} />);
  await userEvent.click(screen.getByRole('button', { name: C.INVITE_PEOPLE }));
  return within(screen.getByRole('dialog', { name: C.INVITE_PEOPLE }));
};
const emails = () => screen.getByRole('textbox', { name: C.EMAILS_LABEL });
const type = (text: string) => fireEvent.change(emails(), { target: { value: text } });
const send = () => userEvent.click(screen.getByRole('button', { name: C.SEND }));
const results = () => within(screen.getByRole('dialog', { name: C.RESULTS_TITLE }));
const line = (email: string) => within(results().getByText(email).closest('li') as HTMLElement);

// jsdom lays nothing out, so it has no scrolling of its own.
const reveal = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  // As a browser that answers a scroll with a promise does.
  Element.prototype.scrollIntoView = reveal.mockResolvedValue(undefined);
  findUnits.mockResolvedValue({ kind: 'found', items: [UNIT], next: null });
});
afterEach(cleanup);

describe('the invite form', () => {
  it('asks for emails, a role and a team, with one way to send', async () => {
    const dialog = await open();
    expect(dialog.getByRole('textbox', { name: C.EMAILS_LABEL })).toBeTruthy();
    expect(dialog.getByRole('combobox', { name: C.ROLE_LABEL }).textContent).toContain('Learner');
    expect(dialog.getByRole('button', { name: TEAM })).toBeTruthy();
    expect(dialog.getByRole('button', { name: C.SEND })).toBeTruthy();
    expect(dialog.getByRole('button', { name: C.CANCEL })).toBeTruthy();
    expect(dialog.queryByText(C.NO_MAIL)).toBeNull();
  });

  it('opens the emails box two lines tall', async () => {
    const dialog = await open();
    expect(dialog.getByRole('textbox', { name: C.EMAILS_LABEL }).getAttribute('rows')).toBe('2');
  });

  it('sizes the emails box itself, so it has no grip to drag it past its tallest', async () => {
    const dialog = await open();
    const surface = dialog.getByRole('textbox', { name: C.EMAILS_LABEL }).parentElement;
    expect(getComputedStyle(surface as HTMLElement).resize).not.toBe('vertical');
  });

  it('says in one sentence each what is missing and who sets it, when the site has no web address', () => {
    expect(C.NO_WEB_ADDRESS).toBe(
      "This site's web address is not set, so no invite link can be made. Whoever runs the server has to set it.",
    );
    expect(C.SEND_REFUSED.no_web_address).toBe(C.NO_WEB_ADDRESS);
    expect(C.INVITE_REFUSED.no_web_address).toBe(C.NO_WEB_ADDRESS);
  });

  it('names the state with one phrase wherever it is named', () => {
    const named = [
      C.NO_MAIL,
      C.LINKS_NO_MAIL,
      C.MAIL_ABOUT.not_configured,
      C.LINK_BECAUSE.not_configured,
    ];
    for (const text of named) {
      expect(text.startsWith(C.MAIL_NOT_SET_UP)).toBe(true);
    }
    expect(C.NO_MAIL).toBe(
      "Email configuration is not set up. You'll get a link to copy for each person.",
    );
  });

  it('says up front when email is not set up', async () => {
    const dialog = await open({ mailReady: false });
    expect(dialog.getByText(C.NO_MAIL)).toBeTruthy();
  });

  it.each([true, false])(
    'opens on the fields, with no word about sign-in accounts (email set up: %s)',
    async (mailReady) => {
      const dialog = await open({ mailReady });
      expect(dialog.queryByText(/sign-in account/)).toBeNull();
    },
  );

  it('offers learner and only the roles this admin may give', async () => {
    const dialog = await open();
    await userEvent.click(dialog.getByRole('combobox', { name: C.ROLE_LABEL }));
    const names = screen.getAllByRole('option').map((option) => option.textContent);
    expect(names).toHaveLength(3);
    expect(names[0]).toContain('Learner');
    expect(names[1]).toContain('Manager');
    expect(names[2]).toContain('Creator');
  });

  it('says which roles may need a one-time code, as the other ways to give a role do', async () => {
    const dialog = await open({ roles: ['manager', 'admin', 'it_admin'] });
    await userEvent.click(dialog.getByRole('combobox', { name: C.ROLE_LABEL }));
    const said = (name: RegExp) => screen.getByRole('option', { name }).textContent;
    expect(said(/^Admin/)).toContain(giveRoleMessage('admin'));
    expect(said(/^Admin/)).toMatch(CODE_NOTE);
    expect(said(/^IT admin/)).toMatch(CODE_NOTE);
    expect(said(/^Manager/)).not.toMatch(CODE_NOTE);
    expect(said(/^Learner/)).not.toMatch(CODE_NOTE);
  });

  it('says people join as learners when the admin may give no role', async () => {
    const dialog = await open({ roles: [] });
    expect(dialog.getByText(C.ONLY_LEARNERS)).toBeTruthy();
  });

  it('has one quiet line in place of the team when there are no teams', async () => {
    const dialog = await open({ teams: 'none' });
    expect(dialog.queryByRole('button', { name: TEAM })).toBeNull();
    expect(dialog.getByText(C.NO_TEAMS)).toBeTruthy();
  });

  it('says nothing about teams when they could not be read', async () => {
    const dialog = await open({ teams: 'unknown' });
    expect(dialog.queryByRole('button', { name: TEAM })).toBeNull();
    expect(dialog.queryByText(C.NO_TEAMS)).toBeNull();
  });
});

describe('the addresses as they are typed', () => {
  it('counts them, however they are separated', async () => {
    const dialog = await open();
    expect(dialog.getByText(C.EMAILS_HINT)).toBeTruthy();
    type('ana@example.com, ben@example.com\ncy@example.com; dee@example.com');
    expect(dialog.getAllByText('4 addresses').length).toBeGreaterThan(0);
    expect(emails().getAttribute('aria-describedby')).toBeTruthy();
  });

  it('marks the ones that are not addresses before anything is sent', async () => {
    const dialog = await open();
    type('ana@example.com, ben@, cy,');
    expect(dialog.getByText(C.notValidCopy(['ben@', 'cy']))).toBeTruthy();
    expect(invite).not.toHaveBeenCalled();
  });

  it('says to add an address when Send is pressed with none typed', async () => {
    const dialog = await open();
    await send();
    expect(dialog.getByText(C.NO_EMAILS)).toBeTruthy();
    expect(emails().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(emails());
    expect(invite).not.toHaveBeenCalled();
  });

  it.each([
    ['none is an address', 'ben@, cy', C.NONE_VALID],
    [
      'there are more than a hundred',
      Array.from({ length: 101 }, (_, index) => `p${index}@example.com`).join('\n'),
      C.tooManyCopy(1),
    ],
  ])('cannot send when %s, and says why on the field at once', async (_what, text, error) => {
    const dialog = await open();
    type(text);
    expect(dialog.getByText(error)).toBeTruthy();
    expect(emails().getAttribute('aria-invalid')).toBe('true');
    expect((dialog.getByRole('button', { name: C.SEND }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(screen.getByRole('form', { name: C.INVITE_PEOPLE }));
    expect(invite).not.toHaveBeenCalled();
  });

  it('can send again once an address is added', async () => {
    const dialog = await open();
    type('ben@');
    type('ben@example.com');
    expect((dialog.getByRole('button', { name: C.SEND }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(dialog.queryByText(C.NONE_VALID)).toBeNull();
  });
});

describe('sending', () => {
  it('sends each address once, as learners with no team by default', async () => {
    invite.mockResolvedValue(sent(invited('ana@example.com')));
    await open();
    type('Ana@Example.com, ana@example.com, ben@example.com');
    await send();
    expect(invite).toHaveBeenCalledWith({
      emails: ['ana@example.com', 'ben@example.com'],
      role: null,
      unitId: null,
    });
  });

  it('sends the role and the team that were picked', async () => {
    invite.mockResolvedValue(sent(invited('ana@example.com')));
    const dialog = await open();
    type('ana@example.com');
    await userEvent.click(dialog.getByRole('combobox', { name: C.ROLE_LABEL }));
    await userEvent.click(screen.getByRole('option', { name: /Manager/ }));
    await userEvent.click(dialog.getByRole('button', { name: TEAM }));
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    await send();
    expect(invite).toHaveBeenCalledWith({
      emails: ['ana@example.com'],
      role: 'manager',
      unitId: UNIT.id,
    });
  });

  it('lets a picked team be taken away again', async () => {
    invite.mockResolvedValue(sent(invited('ana@example.com')));
    const dialog = await open();
    type('ana@example.com');
    const team = () => dialog.getByRole('button', { name: TEAM });
    await userEvent.click(team());
    await userEvent.click(await screen.findByRole('option', { name: /Sales/ }));
    await userEvent.click(team());
    await userEvent.click(await screen.findByRole('option', { name: C.TEAM_NONE }));
    await send();
    expect(invite).toHaveBeenCalledWith(expect.objectContaining({ unitId: null }));
  });

  it('sends what is not an address too, so it gets its own line in the results', async () => {
    invite.mockResolvedValue(sent(invited('ana@example.com')));
    await open();
    type('ana@example.com ben@');
    await send();
    expect(invite).toHaveBeenCalledWith(
      expect.objectContaining({ emails: ['ana@example.com', 'ben@'] }),
    );
  });

  it('sends once however often the button is pressed', async () => {
    let finish: (result: SendResult) => void = () => undefined;
    invite.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await open();
    type('ana@example.com');
    const form = screen.getByRole('form', { name: C.INVITE_PEOPLE });
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(invite).toHaveBeenCalledTimes(1);
    finish(sent(invited('ana@example.com')));
    await waitFor(() => expect(results()).toBeTruthy());
  });

  it.each([
    ['not_allowed', C.SEND_REFUSED.not_allowed],
    ['unreachable', C.SEND_REFUSED.unreachable],
    ['no_web_address', C.NO_WEB_ADDRESS],
  ] as const)(
    'says why when the server refused (%s), and keeps what was typed',
    async (reason, text) => {
      invite.mockResolvedValue({ kind: 'refused', reason, requestId: null });
      const dialog = await open();
      type('ana@example.com');
      await send();
      expect((await dialog.findByRole('alert')).textContent).toBe(text);
      expect((emails() as HTMLTextAreaElement).value).toBe('ana@example.com');
    },
  );

  it('brings what the server said into view, which a short screen would leave below the fold', async () => {
    invite.mockResolvedValue({ kind: 'refused', reason: 'no_web_address', requestId: null });
    const dialog = await open();
    type('ana@example.com');
    await send();
    const alert = await dialog.findByRole('alert');
    expect(reveal.mock.contexts).toContain(alert.parentElement);
  });

  it('gives the reference of a server error', async () => {
    invite.mockResolvedValue({ kind: 'refused', reason: 'failed', requestId: 'req-7' });
    const dialog = await open();
    type('ana@example.com');
    await send();
    expect((await dialog.findByRole('alert')).textContent).toContain('Reference: req-7');
  });

  it('puts a team that is gone on the team field', async () => {
    invite.mockResolvedValue({ kind: 'refused', reason: 'team_gone', requestId: null });
    const dialog = await open();
    type('ana@example.com');
    await send();
    expect(await dialog.findByText(C.SEND_REFUSED.team_gone)).toBeTruthy();
    expect(dialog.queryByRole('alert')).toBeNull();
  });

  it('puts what the server found wrong next to its field', async () => {
    invite.mockResolvedValue({ kind: 'invalid', fields: ['emails'] });
    const dialog = await open();
    type('ana@example.com');
    await send();
    expect(await dialog.findByText(C.FIELD_COPY.emails)).toBeTruthy();
  });

  it('says so when the request never left', async () => {
    invite.mockRejectedValue(new Error('offline'));
    const dialog = await open();
    type('ana@example.com');
    await send();
    expect((await dialog.findByRole('alert')).textContent).toBe(C.NOT_SENT);
  });

  it('reads the page again when the sign-in changed', async () => {
    invite.mockResolvedValue({ kind: 'refused', reason: 'signed_out', requestId: null });
    await open();
    type('ana@example.com');
    await send();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });
});

describe('the results', () => {
  const ALL = sent(
    invited('ana@example.com'),
    invited('ben@example.com', { mail: 'not_configured', link: LINK }),
    invited('cy@example.com', { mail: 'failed', link: `${LINK}-2` }),
    { email: 'dee@example.com', outcome: 'already_member', personId: PERSON_ID },
    { email: 'eve@', outcome: 'invalid' },
  );
  const show = async (result: SendResult = ALL) => {
    invite.mockResolvedValue(result);
    await open();
    type('ana@example.com');
    await send();
    await screen.findByRole('dialog', { name: C.RESULTS_TITLE });
  };

  it('sums up what happened in a heading that takes the focus', async () => {
    await show();
    const heading = results().getByRole('heading', {
      name: '3 invited, 1 already a member, 1 not valid. No email was sent.',
    });
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it.each([
    ['ana@example.com', C.ROW_COPY.sent.label],
    ['ben@example.com', C.ROW_COPY.link.label],
    ['cy@example.com', C.ROW_COPY.failed.label],
    ['dee@example.com', C.ROW_COPY.member.label],
    ['eve@', C.ROW_COPY.invalid.label],
  ])('tags %s as "%s"', async (email, tag) => {
    await show();
    expect(line(email).getByText(tag)).toBeTruthy();
  });

  it.each([
    ['with email set up', sent(invited('ana@example.com'))],
    [
      'with email not set up',
      sent(invited('ana@example.com', { mail: 'not_configured', link: LINK })),
    ],
  ])(
    'says, above the list, that new people also need a sign-in account (%s)',
    async (_what, result) => {
      await show(result);
      const line = results().getByText(
        "New people also need a sign-in account, unless your organisation's own sign-in already knows them.",
      );
      const list = results().getByRole('list', { name: C.RESULTS_LIST });
      expect(line.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    },
  );

  const goneAs = (email: string, marks: object) => ({
    email,
    outcome: 'already_member' as const,
    personId: PERSON_ID,
    deactivated: true,
    ...marks,
  });

  it('tells a deactivated person apart from a member, with no button for them', async () => {
    await show(
      sent(
        { email: 'dee@example.com', outcome: 'already_member', personId: PERSON_ID },
        goneAs('gus@example.com', { hasSignedIn: false, canReactivate: true }),
      ),
    );
    expect(
      results().getByRole('heading', { name: '1 already a member, 1 deactivated' }),
    ).toBeTruthy();
    expect(line('gus@example.com').getByText('Deactivated')).toBeTruthy();
    expect(line('gus@example.com').queryByRole('button')).toBeNull();
    expect(line('gus@example.com').queryByRole('link')).toBeNull();
    expect(line('dee@example.com').queryByText(/deactivated/i)).toBeNull();
  });

  it.each([
    [
      'never signed in: reactivate, then invite',
      { hasSignedIn: false, canReactivate: true },
      'This person is deactivated and never signed in. Reactivate them first, then invite them.',
    ],
    [
      'signed in before: reactivating is enough',
      { hasSignedIn: true, canReactivate: true },
      'This person is deactivated. Reactivating them restores their access, so no invite is needed.',
    ],
    [
      'is not the viewer’s to change: ask someone who can',
      { hasSignedIn: true, canReactivate: false },
      'This person is deactivated. Ask someone who can change them to reactivate them.',
    ],
  ])('says the way back for a deactivated person who %s', async (_who, marks, text) => {
    await show(sent(goneAs('gus@example.com', marks)));
    expect(line('gus@example.com').getByText(text)).toBeTruthy();
    expect(line('gus@example.com').getAllByText(/This person is deactivated/)).toHaveLength(1);
  });

  it('says nothing about sign-in accounts when the install has just made them', async () => {
    await show({ kind: 'sent', results: [invited('ana@example.com')], makesAccounts: true });
    expect(results().getByText('ana@example.com')).toBeTruthy();
    expect(results().queryByText(/sign-in account/)).toBeNull();
  });

  it('says nothing about sign-in accounts when nobody was invited', async () => {
    await show(
      sent(
        { email: 'dee@example.com', outcome: 'already_member', personId: PERSON_ID },
        { email: 'eve@', outcome: 'invalid' },
      ),
    );
    expect(results().queryByText(/sign-in account/)).toBeNull();
  });

  it('has a link to copy only where no mail went out, and says to keep it', async () => {
    await show();
    expect(line('ana@example.com').queryByRole('button')).toBeNull();
    expect(line('ben@example.com').getByRole('button', { name: C.COPY_LINK })).toBeTruthy();
    expect(line('cy@example.com').getByRole('button', { name: C.COPY_LINK })).toBeTruthy();
    expect(results().getByText(C.LINKS_NO_MAIL)).toBeTruthy();
  });

  it('copies the link and says it was copied', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await show();
    fireEvent.click(line('ben@example.com').getByRole('button', { name: C.COPY_LINK }));
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(
      await line('ben@example.com').findByRole('button', { name: C.LINK_COPIED }),
    ).toBeTruthy();
  });

  it('ties each button to its address for a screen reader', async () => {
    await show();
    const copy = line('ben@example.com').getByRole('button', { name: C.COPY_LINK });
    const described = document.getElementById(copy.getAttribute('aria-describedby') ?? '');
    expect(described?.textContent).toBe('ben@example.com');
  });

  it('says plainly that no email was sent when mail is not set up', async () => {
    await show(
      sent(
        invited('ana@example.com', { mail: 'not_configured', link: LINK }),
        invited('ben@example.com', { mail: 'not_configured', link: `${LINK}-2` }),
      ),
    );
    expect(results().getByRole('heading', { name: '2 invited. No email was sent.' })).toBeTruthy();
    expect(line('ana@example.com').getByRole('button', { name: C.COPY_LINK })).toBeTruthy();
    expect(line('ben@example.com').getByRole('button', { name: C.COPY_LINK })).toBeTruthy();
  });

  it('says nothing about links when every mail went out', async () => {
    await show(sent(invited('ana@example.com')));
    expect(results().queryByText(C.KEEP_LINKS)).toBeNull();
  });

  it('sends a failed one again and shows it as sent', async () => {
    resend.mockResolvedValue({ kind: 'resent', mail: 'sent', link: null, nextResendAt: '' });
    await show();
    await userEvent.click(line('cy@example.com').getByRole('button', { name: C.RESEND }));
    expect(resend).toHaveBeenCalledWith(PERSON_ID);
    expect(await line('cy@example.com').findByText(C.ROW_COPY.sent.label)).toBeTruthy();
    expect(line('cy@example.com').queryByRole('button')).toBeNull();
  });

  it('says when to try again if it is too soon to send again', async () => {
    resend.mockResolvedValue({ kind: 'wait', until: null });
    await show();
    await userEvent.click(line('cy@example.com').getByRole('button', { name: C.RESEND }));
    expect(await line('cy@example.com').findByText(C.waitCopy(null))).toBeTruthy();
    expect(line('cy@example.com').getByText(C.ROW_COPY.failed.label)).toBeTruthy();
  });

  it('closes on Done and shows the list as it is now', async () => {
    await show();
    await userEvent.click(results().getByRole('button', { name: C.DONE }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.refresh).toHaveBeenCalled();
  });

  it('fades out as the results, not the form, and gives the focus back to its button', async () => {
    await show();
    await userEvent.click(results().getByRole('button', { name: C.DONE }));
    expect(screen.queryByRole('dialog', { name: C.INVITE_PEOPLE })).toBeNull();
    expect(screen.queryByRole('textbox', { name: C.EMAILS_LABEL })).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: C.INVITE_PEOPLE }));
  });

  it('starts empty when it is opened again', async () => {
    await show();
    await userEvent.click(results().getByRole('button', { name: C.DONE }));
    await userEvent.click(screen.getByRole('button', { name: C.INVITE_PEOPLE }));
    expect((emails() as HTMLTextAreaElement).value).toBe('');
  });
});
