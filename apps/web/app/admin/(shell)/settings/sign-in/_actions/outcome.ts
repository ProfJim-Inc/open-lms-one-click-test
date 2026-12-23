import 'server-only';
import { revalidatePath } from 'next/cache';
import type { ApiFailure } from '../../../../../_api/admin-call';
import type { ChangeReason } from '../_copy/reasons';

export const SIGN_IN_PATH = '/admin/settings/sign-in';

export interface Refused {
  kind: 'refused';
  reason: ChangeReason;
  /** The API's reference for an error, for support. */
  requestId: string | null;
}

export const refused = (reason: ChangeReason, requestId: string | null = null): Refused => ({
  kind: 'refused',
  reason,
  requestId,
});
export const FAILED = refused('failed');

// Failures whose reason is the same whatever was asked.
const PLAIN: Readonly<Partial<Record<ApiFailure['kind'], ChangeReason>>> = {
  forbidden: 'not_allowed',
  not_found: 'gone',
  unreadable: 'unreachable',
  signed_out: 'signed_out',
  account: 'signed_out',
};

// After these the list on the page is no longer what the API holds.
const SHOWS_FRESH: ReadonlySet<ChangeReason> = new Set(['gone', 'not_allowed']);

function whyNot(failure: ApiFailure, conflict: ChangeReason): Refused {
  const plain = PLAIN[failure.kind];
  if (plain !== undefined) {
    return refused(plain);
  }
  switch (failure.kind) {
    case 'conflict':
      return refused(conflict);
    case 'unavailable':
      // The API turns a caller away before doing anything when it cannot check who they are.
      return refused(failure.reason === 'auth' ? 'failed' : 'unreachable');
    case 'error':
      return refused('failed', failure.requestId);
    default:
      return FAILED;
  }
}

// The browser keeps pages it has shown; this makes it ask again for the settings.
export const showFresh = (): void => revalidatePath(SIGN_IN_PATH);

/** Why the API said no, as a plain reason. `conflict` is what a 409 means for this change. */
export function reasonOf(failure: ApiFailure, conflict: ChangeReason): Refused {
  const result = whyNot(failure, conflict);
  if (SHOWS_FRESH.has(result.reason)) {
    showFresh();
  }
  return result;
}

/** A change that was made: the page is read again, and the server's log names it by id only. */
export function changed(event: string, id: string): void {
  showFresh();
  console.info(`Sign-in settings: ${event} (${id}).`);
}
