import { type InvitePasswordResponse } from '@open-lms/contracts';
import { type OpenInvite } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { type AtOnce } from '../scorm/content/at-once.js';
import {
  secondStepFor,
  type FirstPassword,
  type InvitedPerson,
  type PasswordChosen,
  type SignInAccounts,
} from './accounts.js';
import { type AttemptCap } from './attempts.js';
import { liveInviteOf, type LinkDeps } from './held.js';
import { noPasswordHere, passwordRefused, signInServerDown, tooManyTries } from './refusals.js';

export const personOf = (found: OpenInvite): InvitedPerson => ({
  personId: found.personId,
  organisationId: found.organisationId,
  email: found.email,
  secondStep: secondStepFor(found.roles.map(({ role }) => role)),
});

export interface AccountDeps {
  accounts: SignInAccounts;
  log: Log;
}

/** What keeps one link from being tried over and over, or twice at the same moment. */
export interface PasswordGuard {
  tries: AttemptCap;
  oneAtATime: AtOnce;
}

export interface PasswordDeps extends LinkDeps, AccountDeps {
  guard: PasswordGuard;
}

type Refused = Extract<PasswordChosen, { ok: false }>;

const refusalOf = (outcome: Refused): ApiError =>
  outcome.refused === 'rules' ? passwordRefused(outcome.rule) : noPasswordHere(outcome.refused);

// One at a time for an invite, so two requests cannot both find the account without a password.
async function ask(
  { guard }: PasswordDeps,
  first: FirstPassword,
  found: OpenInvite,
  password: string,
): Promise<PasswordChosen> {
  try {
    return await guard.oneAtATime(found.inviteId, () => first.choose(personOf(found), password));
  } catch (err) {
    throw err instanceof ApiError ? err : signInServerDown();
  }
}

/**
 * Sets the first password of the account an invite made, for whoever holds its link. The link is
 * checked first, so one that does not work never reaches the sign-in server, and a try is
 * counted before the server is asked. A password that is there already is never replaced.
 */
export async function chooseFirstPassword(
  deps: PasswordDeps,
  token: string,
  password: string,
): Promise<InvitePasswordResponse> {
  const found = await liveInviteOf(deps, token);
  const ids = { personId: found.personId, inviteId: found.inviteId };
  const refuse = (reason: string, error: ApiError): never => {
    deps.log({ level: 'info', msg: 'invite password refused', ...ids, reason });
    throw error;
  };
  const first = deps.accounts.firstPassword;
  if (!first) {
    return refuse('none', noPasswordHere('none'));
  }
  if (!deps.guard.tries.take(found.inviteId)) {
    return refuse('too_many', tooManyTries());
  }
  const outcome = await ask(deps, first, found, password);
  if (!outcome.ok) {
    return refuse(outcome.refused, refusalOf(outcome));
  }
  deps.log({ level: 'info', msg: 'invite password set', ...ids });
  return { account: 'ready' };
}
