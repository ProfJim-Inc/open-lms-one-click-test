import { type Log } from '../http/request-context.js';
import { noAccounts, type SignInAccounts } from '../invites/accounts.js';
import { fetchHttp } from './http.js';
import { keycloakAccounts } from './keycloak.js';
import { accountSettings } from './settings.js';

type Env = Readonly<Record<string, string | undefined>>;

/**
 * How sign-in accounts are made for this install, read once at start. With no setting given none
 * are, and nothing is logged. Half a set also makes none, with one line that names what is
 * missing and never a value. Throws for an address of the wrong shape.
 */
export function startAccounts(env: Env, log: Log): SignInAccounts {
  const read = accountSettings(env);
  if (read.on) {
    log({ level: 'info', msg: 'invite accounts are on' });
    return keycloakAccounts(read.settings, { http: fetchHttp(), log });
  }
  if (read.missing.length > 0) {
    const are = read.missing.length === 1 ? 'is' : 'are';
    const names = read.missing.join(', ');
    log({ level: 'warn', msg: `invite accounts are off: ${names} ${are} not set on the API` });
  }
  return noAccounts;
}
