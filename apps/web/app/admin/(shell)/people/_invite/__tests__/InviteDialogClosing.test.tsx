import type { InviteResult } from '@open-lms/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSON_ID } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { findUnitsAction } from '../../../roles/_actions/actions';
import { invitePeopleAction, resendInviteAction } from '../../_actions/invite-actions';
import * as C from '../../_copy/invites';
import { InviteButton } from '../InviteDialog';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../../_actions/invite-actions', () => ({
  invitePeopleAction: vi.fn(),
  resendInviteAction: vi.fn(),
}));
vi.mock('../../../roles/_actions/actions', () => ({ findUnitsAction: vi.fn() }));

const LINK = 'https://lms.test/invite/one-time-part';
const EMAIL = 'ana@example.com';
const TEAM = /^Team \(optional\)/;
const result = (changes: Partial<InviteResult>): InviteResult => ({
  email: EMAIL,
  outcome: 'invited',
  personId: PERSON_ID,
  mail: 'sent',
  ...changes,
});

const emails = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: C.EMAILS_LABEL });
const type = (text: string) => fireEvent.change(emails(), { target: { value: text } });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const open = async (): Promise<void> => {
  renderInTheme(<InviteButton setup={{ roles: ['manager'], teams: 'some', mailReady: false }} />);
  await press(C.INVITE_PEOPLE);
};
const showResults = async (changes: Partial<InviteResult>): Promise<void> => {
  vi.mocked(invitePeopleAction).mockResolvedValue({ kind: 'sent', results: [result(changes)] });
  await open();
  type(EMAIL);
  await press(C.SEND);
  await screen.findByRole('dialog', { name: C.RESULTS_TITLE });
};
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
/** Longer than the dialog takes to leave, so one that is closing is seen to be gone. */
const staysOpen = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(screen.queryByRole('dialog')).not.toBeNull();
};

const clickOutside = () =>
  userEvent.click(document.querySelector('[data-overlay-scrim]') as HTMLElement);
const STRAY: [string, () => Promise<unknown>][] = [
  ['a click outside', clickOutside],
  ['Escape', () => userEvent.keyboard('{Escape}')],
];

beforeEach(() => {
  vi.resetAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  vi.mocked(findUnitsAction).mockResolvedValue({ kind: 'found', items: [], next: null });
});
afterEach(cleanup);

describe('closing the form', () => {
  it.each(STRAY)('keeps typed addresses through %s', async (_what, stray) => {
    await open();
    type(EMAIL);
    await stray();
    await staysOpen();
    expect(emails().value).toBe(EMAIL);
  });

  it.each(['Close', C.CANCEL])('closes by %s, whatever is typed', async (name) => {
    await open();
    type(EMAIL);
    await press(name);
    await closed();
  });

  it.each(STRAY)('closes by %s while nothing is typed', async (_what, stray) => {
    await open();
    type(' \n');
    await stray();
    await closed();
  });

  it.each([
    ['role list', () => screen.getByRole('combobox', { name: C.ROLE_LABEL })],
    ['team list', () => screen.getByRole('button', { name: TEAM })],
  ])('closes an open %s by Escape, and only that', async (_what, trigger) => {
    await open();
    type(EMAIL);
    await userEvent.click(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(trigger().getAttribute('aria-expanded')).toBe('false'));
    expect(emails().value).toBe(EMAIL);
  });
});

describe('closing the results', () => {
  it.each(STRAY)('keeps one-time links through %s', async (_what, stray) => {
    await showResults({ mail: 'not_configured', link: LINK });
    await stray();
    await staysOpen();
    expect(screen.getByRole('button', { name: C.COPY_LINK })).toBeTruthy();
  });

  it.each(['Close', C.DONE])('closes by %s while links are shown', async (name) => {
    await showResults({ mail: 'not_configured', link: LINK });
    await press(name);
    await closed();
  });

  it.each(STRAY)('closes by %s when there is no link to lose', async (_what, stray) => {
    await showResults({});
    await stray();
    await closed();
  });

  it('closes by Escape once the only link was replaced by an email', async () => {
    vi.mocked(resendInviteAction).mockResolvedValue({
      kind: 'resent',
      mail: 'sent',
      link: null,
      nextResendAt: '2026-01-01T00:00:00.000Z',
    });
    await showResults({ mail: 'failed', link: LINK });
    await press(C.RESEND);
    const dialog = within(screen.getByRole('dialog'));
    await waitFor(() => expect(dialog.queryByRole('button', { name: C.COPY_LINK })).toBeNull());
    await userEvent.keyboard('{Escape}');
    await closed();
  });
});
