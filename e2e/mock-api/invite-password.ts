// The route that takes a first password, as the real API answers it (see `InvitePasswordBody`
// and `INVITE_PASSWORD_ERRORS` in packages/contracts/src/invites.ts). The password is read and
// dropped: nothing here keeps or repeats it.
import type { IncomingMessage } from 'node:http';
import {
  INVITE_PASSWORD_PATHS,
  InvitePasswordBody,
  type InviteAccount,
  type InvitePasswordResponse,
} from '@open-lms/contracts';
import { failure, type Answer } from './answers.ts';
import type { FoundLink, Meanwhile } from './invite-links.ts';
import { answerInviteOpen, decoded, findLink, isInviteOpenPath, linkRefusal } from './invites.ts';
import { readJson } from './people.ts';

const PASSWORD = /^\/invites\/open\/([^/]+)\/password$/;
export const isInvitePasswordPath = (pathname: string): boolean => PASSWORD.test(pathname);

/** Stands in for the sign-in server's own rules, which come on top of the length. */
export const MOCK_PASSWORD_RULE = 'Use at least one number.';
const FOLLOWS_RULE = /\d/;
const TAKEN: InvitePasswordResponse = { account: 'ready' };
const refusedPassword = (message: string): Answer =>
  failure('validation_failed', [{ path: INVITE_PASSWORD_PATHS.password, message }]);

// What the link has become by the time the password arrives.
const ACCOUNT_NOW: Partial<Record<Meanwhile, InviteAccount>> = {
  has_password: 'ready',
  no_account: 'none',
};
const LINK_NOW: Partial<Record<Meanwhile, 'accepted' | 'gone'>> = {
  accepted: 'accepted',
  expired: 'gone',
};

// Each token's tries against a sign-in server that is down the first time.
const tries = new Map<string, number>();

function isDownNow(token: string): boolean {
  const before = tries.get(token) ?? 0;
  tries.set(token, before + 1);
  return before === 0;
}

type Open = Extract<FoundLink, { kind: 'open' }>;

/** Why the link takes no password at all, whatever the password is. */
function linkRefuses({ invite, meanwhile }: Open): Answer | undefined {
  const gone = meanwhile && LINK_NOW[meanwhile];
  if (gone) {
    return linkRefusal(gone);
  }
  const account = (meanwhile && ACCOUNT_NOW[meanwhile]) ?? invite.account ?? 'none';
  return account === 'needs_password'
    ? undefined
    : failure('conflict', [{ path: INVITE_PASSWORD_PATHS.account, message: account }]);
}

/** The sign-in server's turn, once the password follows its rules. */
function setPassword(token: string, meanwhile: Meanwhile | undefined): Answer {
  if (meanwhile === 'busy') {
    return failure('too_many_requests');
  }
  return meanwhile === 'down' && isDownNow(token)
    ? failure('auth_unavailable')
    : { status: 200, body: TAKEN };
}

/** A password that could be read, for a link that opened: the checks in the order the API makes. */
function take(token: string, link: Open, password: string): Answer {
  const refused = linkRefuses(link);
  if (refused) {
    return refused;
  }
  return FOLLOWS_RULE.test(password)
    ? setPassword(token, link.meanwhile)
    : refusedPassword(MOCK_PASSWORD_RULE);
}

export function answerInvitePassword(pathname: string, body: unknown): Answer {
  const read = InvitePasswordBody.safeParse(body);
  if (!read.success) {
    return refusedPassword('Invalid input');
  }
  const token = decoded(PASSWORD.exec(pathname)?.[1] ?? '');
  const found = findLink(token);
  return found.kind === 'open' ? take(token, found, read.data.password) : linkRefusal(found.kind);
}

export const isInviteLinkPath = (pathname: string): boolean =>
  isInviteOpenPath(pathname) || isInvitePasswordPath(pathname);

/**
 * The page behind a link and the first password sent from it. Nobody is signed in there, so
 * neither asks for a token.
 */
export async function answerInviteLink(req: IncomingMessage, pathname: string): Promise<Answer> {
  return isInvitePasswordPath(pathname) && req.method === 'POST'
    ? answerInvitePassword(pathname, await readJson(req).catch(() => null))
    : answerInviteOpen(pathname);
}
