import { type AdminCall } from './admin-api.js';
import { AccountsFault, type Step } from './fault.js';

/** An account on the sign-in server, as far as this module needs to know it. */
export interface Account {
  id: string;
  /** Kept by a directory the server reads from: its password is not the server's to set. */
  directory: boolean;
}

/** `rule` is the server's own sentence about its password rules, when it gave one. */
export type PasswordSet = { ok: true } | { ok: false; rule: string | undefined };

type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null;
export const userPath = (id: string): string => `/users/${encodeURIComponent(id)}`;
const sameAddress = (a: unknown, b: string): boolean =>
  typeof a === 'string' && a.toLowerCase() === b.toLowerCase();

/** A list the server answered with 200, or a fault that names the call. */
export async function listFrom(call: AdminCall, path: string, step: Step): Promise<unknown[]> {
  const { status, body } = await call({ method: 'GET', path });
  if (status !== 200) {
    throw new AccountsFault('status', { step, status });
  }
  if (!Array.isArray(body)) {
    throw new AccountsFault('unreadable', { step });
  }
  return body;
}

function toAccount(found: Json): Account {
  const { id, federationLink } = found;
  if (typeof id !== 'string' || id === '') {
    throw new AccountsFault('unreadable', { step: 'lookup' });
  }
  return { id, directory: typeof federationLink === 'string' && federationLink !== '' };
}

/**
 * The one account with exactly this address. The server is asked for an exact match and the
 * address is compared again here, so a person is never handed an account whose address only
 * holds theirs. Two accounts with one address is a fault: neither is picked.
 */
export async function findAccount(call: AdminCall, email: string): Promise<Account | undefined> {
  const path = `/users?email=${encodeURIComponent(email)}&exact=true`;
  const listed = await listFrom(call, path, 'lookup');
  if (!listed.every(isObject)) {
    throw new AccountsFault('unreadable', { step: 'lookup' });
  }
  const exact = listed.filter((entry) => sameAddress(entry.email, email));
  if (exact.length > 1) {
    throw new AccountsFault('ambiguous', { step: 'lookup' });
  }
  return exact.length === 1 ? toAccount(exact[0]) : undefined;
}

/** The account a sign-in came from. One the server no longer has is a fault. */
export async function accountById(call: AdminCall, id: string): Promise<Account> {
  const { status, body } = await call({ method: 'GET', path: userPath(id) });
  if (status !== 200) {
    throw new AccountsFault('status', { step: 'lookup', status });
  }
  if (!isObject(body) || body.id !== id) {
    throw new AccountsFault('unreadable', { step: 'lookup' });
  }
  return toAccount(body);
}

/**
 * A new account with no credential. A clash means someone made it a moment ago. The person gives
 * their name at the first sign-in. Asked for here, because the server's own check for a missing
 * name opens the same page with both fields already marked as wrong.
 */
export async function createAccount(call: AdminCall, email: string): Promise<'created' | 'exists'> {
  const requiredActions = ['UPDATE_PROFILE'];
  const body = { username: email, email, emailVerified: true, enabled: true, requiredActions };
  const { status } = await call({ method: 'POST', path: '/users', body });
  if (status === 201) {
    return 'created';
  }
  if (status === 409) {
    return 'exists';
  }
  throw new AccountsFault('status', { step: 'create', status });
}

/**
 * Whether the account can already be signed in to: by a credential of any kind, through a
 * directory, or through another sign-in provider linked to it.
 */
export async function hasWayIn(call: AdminCall, account: Account): Promise<boolean> {
  if (account.directory) {
    return true;
  }
  const credentials = await listFrom(call, `${userPath(account.id)}/credentials`, 'credentials');
  if (credentials.length > 0) {
    return true;
  }
  return isLinked(call, account);
}

/** Whether someone else's sign-in, such as a school's, can sign this account in. */
export async function isLinked(call: AdminCall, { id }: Account): Promise<boolean> {
  return (await listFrom(call, `${userPath(id)}/federated-identity`, 'links')).length > 0;
}

function ruleIn(body: unknown): string | undefined {
  const { error_description: described, errorMessage } = isObject(body) ? body : {};
  const said = [described, errorMessage].find(
    (text): text is string => typeof text === 'string' && text.trim() !== '',
  );
  return said?.trim();
}

/** Sets a password the person keeps: they are not asked to change it at sign-in. */
export async function setPassword(
  call: AdminCall,
  id: string,
  password: string,
): Promise<PasswordSet> {
  const body = { type: 'password', value: password, temporary: false };
  const answer = await call({ method: 'PUT', path: `${userPath(id)}/reset-password`, body });
  if (answer.status === 204 || answer.status === 200) {
    return { ok: true };
  }
  if (answer.status === 400) {
    return { ok: false, rule: ruleIn(answer.body) };
  }
  throw new AccountsFault('status', { step: 'password', status: answer.status });
}
