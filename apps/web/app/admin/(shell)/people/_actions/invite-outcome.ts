import 'server-only';
import { revalidatePath } from 'next/cache';
import type { ApiFailure } from '../../../../_api/admin-call';
import { PEOPLE_PATH } from '../_list/list-state';

/** Why an invite was not sent, sent again or cancelled. The words are in `_copy/invites`. */
export type InviteReason =
  | 'not_allowed'
  | 'team_gone'
  | 'not_invited'
  | 'gone'
  | 'no_web_address'
  | 'unreachable'
  | 'signed_out'
  | 'failed';

export interface Refused {
  kind: 'refused';
  reason: InviteReason;
  /** The API's reference for an error, for support. */
  requestId: string | null;
}

export const refused = (reason: InviteReason, requestId: string | null = null): Refused => ({
  kind: 'refused',
  reason,
  requestId,
});
export const FAILED = refused('failed');

/** What a "no such thing" and a "not as things stand" mean for the change that was asked. */
export interface Meanings {
  notFound: InviteReason;
  conflict: InviteReason;
}

// Failures whose reason is the same whatever was asked.
const PLAIN: Readonly<Partial<Record<ApiFailure['kind'], InviteReason>>> = {
  forbidden: 'not_allowed',
  unreadable: 'unreachable',
  signed_out: 'signed_out',
  account: 'signed_out',
};

// After these the people on the page are no longer what the API holds, or may not be: with no
// clear answer the change may still have been made.
const SHOWS_FRESH: ReadonlySet<InviteReason> = new Set([
  'unreachable',
  'not_allowed',
  'team_gone',
  'not_invited',
  'gone',
]);

// The API's own name, in a conflict's details, for an install never told its web address.
const WEB_ADDRESS = 'webAddress';

const conflictOf = (paths: readonly string[] | undefined, means: Meanings): InviteReason =>
  paths?.includes(WEB_ADDRESS) ? 'no_web_address' : means.conflict;

function whyNot(failure: ApiFailure, means: Meanings): Refused {
  const plain = PLAIN[failure.kind];
  if (plain !== undefined) {
    return refused(plain);
  }
  switch (failure.kind) {
    case 'not_found':
      return refused(means.notFound);
    case 'conflict':
      return refused(conflictOf(failure.paths, means));
    case 'unavailable':
      // The API turns a caller away before doing anything when it cannot check who they are.
      return refused(failure.reason === 'auth' ? 'failed' : 'unreachable');
    case 'error':
      return refused('failed', failure.requestId);
    default:
      return FAILED;
  }
}

// The browser keeps pages it has shown; this makes it ask again for the list and the person.
export const showFresh = (): void => revalidatePath(PEOPLE_PATH, 'layout');

/** Why the API said no, as a plain reason. */
export function reasonOf(failure: ApiFailure, means: Meanings): Refused {
  const result = whyNot(failure, means);
  if (SHOWS_FRESH.has(result.reason)) {
    showFresh();
  }
  return result;
}

/** A change that was made: the people are read again, and the server's log says what, by id or count only. */
export function changed(event: string, about: string): void {
  showFresh();
  console.info(`People: ${event} (${about}).`);
}
