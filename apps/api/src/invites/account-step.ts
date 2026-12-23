import { type Log } from '../http/request-context.js';
import { type InvitedPerson, type SignInAccounts } from './accounts.js';
import { withDeadline } from '../mail/deadline.js';
import { type InviteDeps, type Sender, type ToSend } from './send.js';

const AT_ONCE = 5;

/** `DEADLINE`: not done in its time. `SKIPPED`: not tried, the time for the list was up. */
type Why = 'ERROR' | 'DEADLINE' | 'SKIPPED';

export interface AccountStep {
  accounts: SignInAccounts;
  log: Log;
}

/** The sign-in account of one invited person, waited for at most `ms`. */
export interface AccountWanted {
  person: InvitedPerson;
  inviteId: string;
  ms: number;
}

/**
 * Asks for the account and says whether it was made in its time. One that could not be made, or
 * not in time, is logged by ids and a fixed word, and stops nothing: the invite goes out and its
 * link works. This time is the account's own. None of it comes out of the time a mail may take.
 */
export async function ensureAccountWithin(
  { accounts, log }: AccountStep,
  { person, inviteId, ms }: AccountWanted,
): Promise<boolean> {
  const reason = ms <= 0 ? 'SKIPPED' : await made(accounts, person, ms);
  if (reason !== 'MADE') {
    const { personId } = person;
    log({ level: 'warn', msg: 'invite account failed', personId, inviteId, reason });
  }
  return reason === 'MADE';
}

// Still under way after its time, it is left to finish: whatever it ends in is not waited for.
function made(accounts: SignInAccounts, person: InvitedPerson, ms: number) {
  const asked = Promise.resolve()
    .then(() => accounts.ensureFor(person))
    .then(
      (): Why | 'MADE' => 'MADE',
      (): Why => 'ERROR',
    );
  return withDeadline<Why | 'MADE'>(asked, ms, () => 'DEADLINE');
}

/**
 * The accounts of one request: a few at a time, all within one deadline of their own, before any
 * mail is sent. A sign-in server that is slow or gone costs this long at most, once, and no mail.
 */
export async function ensureAccounts(
  deps: InviteDeps,
  from: Sender,
  items: readonly ToSend[],
): Promise<void> {
  const { accounts, accountTimeoutMs, accountBatchTimeoutMs } = deps.setup;
  const deadline = Date.now() + accountBatchTimeoutMs;
  const queue = [...items];
  const work = async (): Promise<void> => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const ms = Math.min(deadline - Date.now(), accountTimeoutMs);
      await ensureAccountWithin(
        { accounts, log: deps.log },
        { person: personFor(from, item), inviteId: item.inviteId, ms },
      );
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
}

export const personFor = (from: Sender, item: ToSend): InvitedPerson => ({
  personId: item.personId,
  email: item.email,
  organisationId: from.organisationId,
  secondStep: item.secondStep,
});
