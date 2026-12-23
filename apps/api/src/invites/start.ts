import { reasonOf } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { type Mailer } from '../mail/mailer.js';
import { startMail } from '../mail/start.js';
import { startAccounts } from '../sign-in-accounts/start.js';
import { type SignInAccounts } from './accounts.js';
import { webOriginOf } from './setup.js';

type Env = Readonly<Record<string, string | undefined>>;

export interface StartedInvites {
  mailer: Mailer;
  webOrigin: string | undefined;
  accounts: SignInAccounts;
}

class SettingsRefused extends Error {}

/**
 * Reads the mail settings, the web address and the account settings once, at start. Settings that
 * cannot be used are written as one log line that names what is wrong, never a value, and stop
 * the start.
 */
export function startInvites(env: Env, log: Log): StartedInvites {
  try {
    const started = {
      mailer: startMail(env),
      webOrigin: webOriginOf(env),
      accounts: startAccounts(env, log),
    };
    if (started.webOrigin === undefined) {
      log({ level: 'warn', msg: 'invites are off: LMS_WEB_URL is not set on the API' });
    }
    return started;
  } catch (err) {
    log({ level: 'error', msg: 'invite settings refused', reason: reasonOf(err) });
    throw new SettingsRefused(
      'The invite settings cannot be used. See the line logged before this.',
    );
  }
}
