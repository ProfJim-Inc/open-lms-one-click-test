import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import * as C from '../../_copy/invites';
import { InviteButton } from '../InviteDialog';
import { TYPING_PAUSE_MS } from '../useInviteForm';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../../_actions/invite-actions', () => ({
  invitePeopleAction: vi.fn(),
  resendInviteAction: vi.fn(),
}));
vi.mock('../../../roles/_actions/actions', () => ({ findUnitsAction: vi.fn() }));

const emails = () => screen.getByRole('textbox', { name: C.EMAILS_LABEL });
const type = (text: string) => fireEvent.change(emails(), { target: { value: text } });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const sendIsOff = () =>
  (screen.getByRole('button', { name: C.SEND }) as HTMLButtonElement).disabled;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  renderInTheme(<InviteButton setup={{ roles: [], teams: 'none', mailReady: true }} />);
  fireEvent.click(screen.getByRole('button', { name: C.INVITE_PEOPLE }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('an address that is still being typed', () => {
  it('is not called wrong, and cannot be sent yet', () => {
    type('ben@exam');
    expect(screen.queryByText(C.NONE_VALID)).toBeNull();
    expect(emails().getAttribute('aria-invalid')).not.toBe('true');
    expect(sendIsOff()).toBe(true);
  });

  it('is called wrong once the typing stops', () => {
    type('ben@exam');
    wait(TYPING_PAUSE_MS);
    expect(screen.getByText(C.NONE_VALID)).toBeTruthy();
  });

  it('starts the wait again with each letter, and takes the error away', () => {
    type('ben@e');
    wait(TYPING_PAUSE_MS - 1);
    type('ben@ex');
    wait(TYPING_PAUSE_MS - 1);
    expect(screen.queryByText(C.NONE_VALID)).toBeNull();
    wait(1);
    expect(screen.getByText(C.NONE_VALID)).toBeTruthy();
    type('ben@exa');
    expect(screen.queryByText(C.NONE_VALID)).toBeNull();
  });

  it('is left out of the warning about the addresses before it', () => {
    type('ana@example.com, cy, ben@exam');
    expect(screen.getByText(C.notValidCopy(['cy']))).toBeTruthy();
    wait(TYPING_PAUSE_MS);
    expect(screen.getByText(C.notValidCopy(['cy', 'ben@exam']))).toBeTruthy();
  });

  it('waits again when a letter is taken back, though that text was checked before', () => {
    type('ben@e');
    wait(TYPING_PAUSE_MS);
    type('ben@ex');
    type('ben@e');
    expect(screen.queryByText(C.NONE_VALID)).toBeNull();
    wait(TYPING_PAUSE_MS);
    expect(screen.getByText(C.NONE_VALID)).toBeTruthy();
  });

  it.each([
    ['a closed quote', '"Lee, Ana" <ana@exam'],
    ['a quote still open', '"Lee, An'],
    ['a quote still open after a finished one', '"Lee, Ana" <ana@example.com>, "Ray; B'],
  ])('may have a name with a comma in front of it: %s', (_name, text) => {
    type(text);
    expect(screen.queryByText(C.NONE_VALID)).toBeNull();
    expect(screen.queryByText(/not a valid address/)).toBeNull();
  });
});
