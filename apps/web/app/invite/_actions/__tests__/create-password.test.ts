// @vitest-environment node
import { INVITE_LIMITS } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendInvitePassword } from '../../../_api/invite-password';
import { createPassword } from '../create-password';

vi.mock('../../../_api/invite-password', () => ({ sendInvitePassword: vi.fn() }));

const send = vi.mocked(sendInvitePassword);
// Built here so no scanner reads them as real secrets.
const LINK_PART = ['abc', 'DEF', '123'].join('-');
const TYPED = ['harbour', 'Quay', '2026'].join('-');
const logs = (['error', 'warn', 'info', 'log'] as const).map((level) =>
  vi.spyOn(console, level).mockImplementation(() => undefined),
);

beforeEach(() => {
  send.mockReset();
  send.mockResolvedValue({ kind: 'set' });
});
afterEach(() => logs.forEach((log) => log.mockClear()));

describe('creating a first password from the page behind a link', () => {
  it('sends a good password on for the link, as typed', async () => {
    const typed = ` ${TYPED} `;
    expect(await createPassword(LINK_PART, typed)).toEqual({ kind: 'set' });
    expect(send).toHaveBeenCalledWith(LINK_PART, typed);
  });

  it.each([
    ['empty', ''],
    ['short', 'a'.repeat(INVITE_LIMITS.passwordMin - 1)],
    ['long', 'a'.repeat(INVITE_LIMITS.passwordMax + 1)],
    ['empty', 12345678],
    ['empty', undefined],
  ])('answers "%s" itself for a password the API would not take', async (problem, typed) => {
    expect(await createPassword(LINK_PART, typed)).toEqual({ kind: 'invalid', problem });
    expect(send).not.toHaveBeenCalled();
  });

  it('says the link is gone when what it was handed is not a link', async () => {
    expect(await createPassword({ token: LINK_PART }, TYPED)).toEqual({ kind: 'link_gone' });
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    [{ kind: 'refused', message: 'Use at least one number.' }],
    [{ kind: 'link_gone' }],
    [{ kind: 'joined' }],
    [{ kind: 'has_password' }],
    [{ kind: 'no_account' }],
    [{ kind: 'wait' }],
    [{ kind: 'unavailable' }],
  ] as const)('passes on what the API said: %o', async (answer) => {
    send.mockResolvedValue(answer);
    expect(await createPassword(LINK_PART, TYPED)).toEqual(answer);
  });

  it('logs that a password was created, and neither the password nor the link', async () => {
    await createPassword(LINK_PART, TYPED);
    await createPassword(LINK_PART, 'short');
    const said = JSON.stringify(logs.map((log) => log.mock.calls));
    expect(said).toContain('first password');
    expect(said).not.toContain(TYPED);
    expect(said).not.toContain(LINK_PART);
  });

  it('logs nothing when no password was created', async () => {
    send.mockResolvedValue({ kind: 'has_password' });
    await createPassword(LINK_PART, TYPED);
    expect(logs.flatMap((log) => log.mock.calls)).toEqual([]);
  });
});
