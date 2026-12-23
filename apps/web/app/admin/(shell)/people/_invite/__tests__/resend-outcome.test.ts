import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSON_ID } from '../../../../../../test/people';
import { resendInviteAction } from '../../_actions/invite-actions';
import type { ResendResult } from '../../_actions/invites';
import { INVITE_REFUSED, LINK_BECAUSE, NOT_SENT, waitCopy } from '../../_copy/invites';
import { askResend, resentOf } from '../resend-outcome';

vi.mock('../../_actions/invite-actions', () => ({ resendInviteAction: vi.fn() }));

const action = vi.mocked(resendInviteAction);
const NEXT = '2026-12-21T12:01:00.000Z';
const LINK = 'https://lms.test/invite/one-time-part';
const resent = (changes: Partial<Extract<ResendResult, { kind: 'resent' }>>): ResendResult => ({
  kind: 'resent',
  mail: 'sent',
  link: null,
  nextResendAt: NEXT,
  ...changes,
});
const refusedFor = (
  reason: 'not_invited' | 'no_web_address' | 'failed' | 'signed_out',
  requestId = null as string | null,
) => ({ kind: 'refused', reason, requestId }) as const;

beforeEach(() => {
  action.mockReset();
});

describe('what a resend ended as', () => {
  it.each([
    ['the mail went out', resent({}), { kind: 'sent' }],
    [
      'mail is not set up',
      resent({ mail: 'not_configured', link: LINK }),
      { kind: 'link', link: LINK, because: 'not_configured' },
    ],
    [
      'the mail failed',
      resent({ mail: 'failed', link: LINK }),
      { kind: 'link', link: LINK, because: 'failed' },
    ],
    // No link to pass on: all that can be said is that nothing went out.
    [
      'the mail failed with no link',
      resent({ mail: 'failed' }),
      { kind: 'said', text: LINK_BECAUSE.failed },
    ],
    ['it was too soon', { kind: 'wait', until: null }, { kind: 'said', text: waitCopy(null) }],
    [
      'the person has no invite now',
      refusedFor('not_invited'),
      { kind: 'said', text: INVITE_REFUSED.not_invited },
    ],
    [
      'the site has no web address',
      refusedFor('no_web_address'),
      { kind: 'said', text: INVITE_REFUSED.no_web_address },
    ],
    [
      'the server failed',
      refusedFor('failed', 'req-1'),
      { kind: 'said', text: `${INVITE_REFUSED.failed} Reference: req-1` },
    ],
    ['it was never sent', { kind: 'not_sent' }, { kind: 'said', text: NOT_SENT }],
  ] as const)('when %s', (_what, result, outcome) => {
    expect(resentOf(result)).toMatchObject(outcome);
  });

  it('says the time a wait ends', () => {
    const said = resentOf({ kind: 'wait', until: NEXT });
    expect(said).toMatchObject({ kind: 'said' });
    expect((said as { text: string }).text).toMatch(/You can send another at \d\d:\d\d:\d\d\.$/);
  });

  it('marks a changed sign-in, so the page is read again', () => {
    expect(resentOf(refusedFor('signed_out'))).toMatchObject({ kind: 'said', reload: true });
    expect(resentOf(refusedFor('failed'))).toMatchObject({ kind: 'said', reload: false });
  });
});

describe('asking for a resend', () => {
  it('sends the person and reads the answer', async () => {
    action.mockResolvedValue(resent({}));
    expect(await askResend(PERSON_ID)).toEqual({ kind: 'sent' });
    expect(action).toHaveBeenCalledWith(PERSON_ID);
  });

  it('says so when the request never left', async () => {
    action.mockRejectedValue(new Error('offline'));
    expect(await askResend(PERSON_ID)).toMatchObject({ kind: 'said', text: NOT_SENT });
  });
});
