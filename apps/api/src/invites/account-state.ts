import { type InviteAccount } from '@open-lms/contracts';
import { type OpenInvite } from '@open-lms/db';
import { type FirstPassword } from './accounts.js';
import { ensureAccountWithin, type AccountStep } from './account-step.js';
import { withDeadline } from '../mail/deadline.js';
import { type Shared } from './shared-work.js';
import { personOf } from './password.js';

/** What holds making an account from a link to once at a time for an invite, in bounded time. */
export interface Making {
  once: Shared<InviteAccount>;
  withinMs: number;
}

export interface StateDeps extends AccountStep {
  making: Making;
}

/** One opening of a link: whose account, and when the page stops waiting for it. */
interface Opening {
  first: FirstPassword;
  found: OpenInvite;
  until: number;
}

const stateBy = <T>(
  { first, found, until }: Opening,
  onLate: () => T,
): Promise<InviteAccount | T> =>
  withDeadline<InviteAccount | T>(first.stateOf(personOf(found)), until - Date.now(), onLate);

/**
 * An invite that went out while the sign-in server was down, slow or busy left a link and no
 * account. The admin's invite is what allows the account: the link only finishes it, the same
 * way the invite would have, and in what is left of the time one account may take.
 */
async function finish(deps: StateDeps, opening: Opening): Promise<InviteAccount> {
  const { found, until } = opening;
  const { personId, inviteId } = found;
  const ms = until - Date.now();
  if (!(await ensureAccountWithin(deps, { person: personOf(found), inviteId, ms }))) {
    return 'none';
  }
  deps.log({ level: 'info', msg: 'invite account made on open', personId, inviteId });
  return stateBy(opening, () => 'none');
}

/**
 * Reads the account, and makes one that is absent. Whoever joins a making under way waits for it
 * in their own time, not in that of the one who began it.
 */
async function readOrMade(deps: StateDeps, opening: Opening): Promise<InviteAccount> {
  const state = await stateBy(opening, () => 'late' as const);
  if (state === 'late') {
    throw new Error('The account was not read in its time');
  }
  if (state !== 'none') {
    return state;
  }
  const making = deps.making.once(opening.found.inviteId, () => finish(deps, opening));
  return withDeadline<InviteAccount>(making, opening.until - Date.now(), () => 'none');
}

/**
 * The invited person's sign-in account, for the page behind their working link. `none` on an
 * install that makes no accounts, and when the sign-in server cannot be asked in time or the
 * account cannot be made: the page still opens. An account that is there is only read, never
 * changed, and one that was not read is never made.
 */
export async function accountOf(deps: StateDeps, found: OpenInvite): Promise<InviteAccount> {
  const { firstPassword: first } = deps.accounts;
  if (!first) {
    return 'none';
  }
  try {
    return await readOrMade(deps, { first, found, until: Date.now() + deps.making.withinMs });
  } catch {
    const { personId, inviteId } = found;
    deps.log({ level: 'warn', msg: 'invite account check failed', personId, inviteId });
    return 'none';
  }
}
