import { isRealInstall } from '../config.js';
import { ApiError } from '../errors.js';
import { noMailer, type Mailer } from '../mail/mailer.js';
import { webOrigin } from '../mail/web-origin.js';
import { noAccounts, type SignInAccounts } from './accounts.js';
import { type AttemptLimit } from './attempts.js';

/** What inviting needs from outside the API. */
export interface InviteSetup {
  mailer: Mailer;
  accounts: SignInAccounts;
  /**
   * The public address of the web app, without a path: every invite link starts with it. Not
   * there on a real install that was never told it, where no invite is made.
   */
  webOrigin: string | undefined;
  /** The longest one mail may take, and all the mails of one request together, in milliseconds. */
  sendTimeoutMs: number;
  batchTimeoutMs: number;
  /**
   * The longest making one sign-in account may be waited for, and all the accounts of one
   * request together. Their own time: none of it comes out of the mails'.
   */
  accountTimeoutMs: number;
  accountBatchTimeoutMs: number;
  /** How often a first password may be tried with one invite's link. */
  passwordTries: AttemptLimit;
}

const LOCAL_WEB = 'http://localhost:3000';

/** With nothing given: no mail, no accounts to make, and links for a web app on this machine. */
export const inviteSetup = (given: Partial<InviteSetup> = {}): InviteSetup => ({
  mailer: noMailer,
  accounts: noAccounts,
  webOrigin: LOCAL_WEB,
  // Accounts and mails together stay under the 30 seconds the web app waits for an answer.
  sendTimeoutMs: 10_000,
  batchTimeoutMs: 20_000,
  accountTimeoutMs: 5_000,
  accountBatchTimeoutMs: 7_000,
  passwordTries: { most: 5, windowMs: 15 * 60_000 },
  ...given,
});

type Env = Readonly<Record<string, string | undefined>>;

/**
 * `LMS_WEB_URL`, checked at start, as the origin every invite link begins with. A link is never
 * built from what a request says its host is. Unset, a developer's machine gets the web app on
 * it; a real install gets none, since a link to this machine would reach nobody.
 */
export const webOriginOf = (env: Env): string | undefined =>
  webOrigin(env) ?? (isRealInstall(env) ? undefined : LOCAL_WEB);

export type ReadySetup = InviteSetup & { webOrigin: string };

/** The setup, once it is known where links lead. Refused before anyone is added. */
export function readySetup(setup: InviteSetup): ReadySetup {
  const { webOrigin: known } = setup;
  if (known === undefined) {
    throw new ApiError(
      'conflict',
      'This install has not been told its web address (LMS_WEB_URL), so no invite link can be made',
      // What a screen tells this refusal by: it shares its code with every other conflict.
      [{ path: 'webAddress', message: 'not set' }],
    );
  }
  return { ...setup, webOrigin: known };
}

/** Ends what a mailer keeps open. One that keeps nothing open has no `close`. */
export function closeMailer(mailer: Mailer): void {
  if ('close' in mailer && typeof mailer.close === 'function') {
    mailer.close();
  }
}
