import { isIri } from '../../xapi/formats/iri.js';
import { isPlainObject } from '../../xapi/statement/shape.js';
import { type Account } from '../../xapi/statement/types.js';

/** The learner as cmi5 names it: an Agent with an account and nothing else (8.1.3, 9.2). */
export interface Cmi5Actor {
  objectType: 'Agent';
  account: Account;
}

const ACTOR_KEYS = new Set(['objectType', 'account']);
const OTHER_IDENTIFIERS = ['mbox', 'mbox_sha1sum', 'openid'];

/** Why `value` cannot be a launch actor, or undefined when it can. */
export function checkCmi5Actor(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return 'The actor must be an object.';
  }
  if (value.objectType !== 'Agent') {
    return 'The actor must be an Agent (9.2).';
  }
  const account = value.account;
  if (!isPlainObject(account)) {
    return 'The actor must have an account (9.2).';
  }
  // 8.1.3: the actor SHOULD NOT carry personal data, so a name or an email address is left out.
  if (Object.keys(value).some((key) => !ACTOR_KEYS.has(key))) {
    return 'The actor must hold only objectType and account (8.1.3).';
  }
  if (typeof account.homePage !== 'string' || !isIri(account.homePage)) {
    return 'The account homePage must be an IRI.';
  }
  if (typeof account.name !== 'string' || account.name === '') {
    return 'The account name must not be empty.';
  }
  return undefined;
}

/** True when `value` identifies the same learner as `actor`: the same account, no other identifier. */
export function sameCmi5Actor(value: unknown, actor: Cmi5Actor): boolean {
  if (!isPlainObject(value) || !isPlainObject(value.account)) {
    return false;
  }
  if (value.objectType !== undefined && value.objectType !== 'Agent') {
    return false;
  }
  if (OTHER_IDENTIFIERS.some((key) => value[key] !== undefined)) {
    return false;
  }
  return (
    value.account.homePage === actor.account.homePage && value.account.name === actor.account.name
  );
}

export function copyCmi5Actor(actor: Cmi5Actor): Cmi5Actor {
  return {
    objectType: 'Agent',
    account: { homePage: actor.account.homePage, name: actor.account.name },
  };
}
