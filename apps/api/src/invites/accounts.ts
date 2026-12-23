import { needsCode, type InviteAccount, type SignInCode } from '@open-lms/contracts';
import { adminMfaRequired } from '../auth/settings.js';

export interface InvitedPerson {
  personId: string;
  organisationId: string;
  email: string;
  /**
   * A role of theirs is only given to a sign-in that proved a one-time code, so their account
   * has to be one the sign-in server asks for it.
   */
  secondStep: boolean;
}

/** By the setting and the one list of roles that need a code: the ones sign-in itself goes by. */
export const secondStepFor = (roles: readonly string[]): boolean =>
  adminMfaRequired(process.env) && roles.some(needsCode);

/**
 * How choosing a first password went. `ready`: the account can be signed in to already, so
 * nothing was set. `none`: there is no account to set it on. `rules`: the sign-in server's
 * password rules refused it, with its own sentence about them when it gave one.
 */
export type PasswordChosen =
  | { ok: true }
  | { ok: false; refused: 'ready' | 'none' }
  | { ok: false; refused: 'rules'; rule?: string };

/** The first password of the account an invite made, chosen by whoever holds the invite link. */
export interface FirstPassword {
  stateOf(person: InvitedPerson): Promise<InviteAccount>;
  /** Sets a password only on an account that has none, and never replaces one. */
  choose(person: InvitedPerson, password: string): Promise<PasswordChosen>;
}

/** Whose account it is. `signInId` is the one their sign-in carries, null before the first. */
export interface PersonLater extends Pick<InvitedPerson, 'personId' | 'email'> {
  signInId: string | null;
}

/** For someone given a role that needs a code after their account was made. */
export interface CodeLater {
  /** The sign-in server's role that makes it ask. */
  readonly serverRole: string;
  /** Turns the code on where that is safe, and says how things stand. Throws when it cannot tell. */
  turnOn(person: PersonLater): Promise<SignInCode['state']>;
}

/**
 * Makes sure an invited person can get a sign-in account. With `noAccounts` nothing is done: an
 * organisation's own sign-in (school or company) already knows its people. An install that runs
 * the bundled sign-in server can have the account made here ("Accounts for other people" in
 * docs/deploy.md), without the invite service changing.
 */
export interface SignInAccounts {
  ensureFor(person: InvitedPerson): Promise<void>;
  /** There only when the person can choose their first password through their invite link. */
  readonly firstPassword?: FirstPassword;
  /** There only when the sign-in server can be told to ask someone for a one-time code. */
  readonly codeLater?: CodeLater;
}

/**
 * For the answer to an invite: said only by an install that makes each account and lets the
 * person choose its password, so nobody is told to make accounts by hand. About the install,
 * never about one person or account.
 */
export const installFact = (accounts: SignInAccounts): { makesAccounts?: true } =>
  accounts.firstPassword === undefined ? {} : { makesAccounts: true };

export const noAccounts: SignInAccounts = { ensureFor: () => Promise.resolve() };
