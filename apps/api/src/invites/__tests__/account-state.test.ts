import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type InviteAccount } from '@open-lms/contracts';
import { type OpenInvite } from '@open-lms/db';
import { accountOf } from '../account-state.js';
import { sharedByKey } from '../shared-work.js';

const FOUND: OpenInvite = {
  inviteId: 'invite-1',
  personId: 'person-1',
  organisationId: 'organisation-1',
  organisationName: 'Harbour Training',
  email: 'ana@example.com',
  roles: [],
};

// On a clock the test moves: what is proven is who waits how long, on a machine of any speed.
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('accountOf', () => {
  it('gives reading and making one time between them, not one each', async () => {
    const slowRead = () =>
      new Promise<InviteAccount>((resolve) => setTimeout(() => resolve('none'), 300));
    const ensureFor = vi.fn(() => new Promise<never>(() => undefined));
    const answered = vi.fn();

    void accountOf(
      {
        accounts: { ensureFor, firstPassword: { stateOf: slowRead, choose: vi.fn() } },
        log: vi.fn(),
        making: { once: sharedByKey(), withinMs: 500 },
      },
      FOUND,
    ).then(answered);

    await vi.advanceTimersByTimeAsync(499);
    expect(ensureFor).toHaveBeenCalledTimes(1);
    expect(answered).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(answered).toHaveBeenCalledWith('none');
  });
});
