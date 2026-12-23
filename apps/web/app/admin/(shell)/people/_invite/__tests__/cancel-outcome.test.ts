import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSON_ID } from '../../../../../../test/people';
import { cancelInviteAction } from '../../_actions/invite-actions';
import { INVITE_REFUSED, NOT_SENT } from '../../_copy/invites';
import { askCancel } from '../cancel-outcome';

vi.mock('../../_actions/invite-actions', () => ({ cancelInviteAction: vi.fn() }));

const action = vi.mocked(cancelInviteAction);

beforeEach(() => {
  action.mockReset();
});

describe('asking to cancel an invite', () => {
  it('sends the person and says it is cancelled', async () => {
    action.mockResolvedValue({ kind: 'cancelled' });
    expect(await askCancel(PERSON_ID)).toEqual({ kind: 'cancelled' });
    expect(action).toHaveBeenCalledWith(PERSON_ID);
  });

  it.each([
    ['not_invited', null, INVITE_REFUSED.not_invited, false],
    ['failed', 'req-3', `${INVITE_REFUSED.failed} Reference: req-3`, false],
    ['signed_out', null, INVITE_REFUSED.signed_out, true],
  ] as const)('says why it was refused (%s)', async (reason, requestId, text, reload) => {
    action.mockResolvedValue({ kind: 'refused', reason, requestId });
    expect(await askCancel(PERSON_ID)).toEqual({ kind: 'said', text, reload });
  });

  it('says so when the request never left', async () => {
    action.mockRejectedValue(new Error('offline'));
    expect(await askCancel(PERSON_ID)).toEqual({ kind: 'said', text: NOT_SENT, reload: false });
  });
});
