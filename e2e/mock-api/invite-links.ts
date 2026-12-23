// What the invite links that always answer the same way lead to. Nobody is signed in on the page
// behind one, so these are shared by every test and never change: what happens "meanwhile" is
// part of the link, not something a test does to it.
import type { InviteAccount, InviteOpenResponse } from '@open-lms/contracts';
import { INVITE_TOKENS } from './invite-tokens.ts';
import { MOCK_ORGANISATION_NAME } from './invites-rules.ts';

/** What happened between opening the page and sending the password. */
export type Meanwhile = 'has_password' | 'no_account' | 'expired' | 'accepted' | 'busy' | 'down';

export type FoundLink =
  | { kind: 'open'; invite: InviteOpenResponse; meanwhile?: Meanwhile }
  | { kind: 'accepted' }
  | { kind: 'gone' };

function open(email: string, account?: InviteAccount, meanwhile?: Meanwhile): FoundLink {
  const landing = email.startsWith('tomas') ? '/admin' : '/';
  const invite = { organisationName: MOCK_ORGANISATION_NAME, email, landing } as const;
  return { kind: 'open', invite: account ? { ...invite, account } : invite, meanwhile };
}

const NEW_PERSON = 'mira.costa@example.org';
const waiting = (meanwhile?: Meanwhile): FoundLink => open(NEW_PERSON, 'needs_password', meanwhile);

const FIXED: Readonly<Record<string, FoundLink>> = {
  [INVITE_TOKENS.learner]: open('noor.halim@example.org'),
  [INVITE_TOKENS.admin]: open('tomas.reyes@example.org'),
  [INVITE_TOKENS.joined]: { kind: 'accepted' },
  [INVITE_TOKENS.ready]: open(NEW_PERSON, 'ready'),
  [INVITE_TOKENS.none]: open(NEW_PERSON, 'none'),
  [INVITE_TOKENS.password]: waiting(),
  [INVITE_TOKENS.passwordSet]: waiting('has_password'),
  [INVITE_TOKENS.passwordNone]: waiting('no_account'),
  [INVITE_TOKENS.passwordExpired]: waiting('expired'),
  [INVITE_TOKENS.passwordJoined]: waiting('accepted'),
  [INVITE_TOKENS.passwordBusy]: waiting('busy'),
  [INVITE_TOKENS.passwordDown]: waiting('down'),
};

// A test may add `~<anything>` to a token to get a counter of its own.
const NONCE = /~.*$/;

export const fixedLink = (token: string): FoundLink | undefined =>
  Object.hasOwn(FIXED, token.replace(NONCE, '')) ? FIXED[token.replace(NONCE, '')] : undefined;
