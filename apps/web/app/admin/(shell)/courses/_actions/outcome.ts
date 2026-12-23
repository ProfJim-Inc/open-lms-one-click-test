import 'server-only';
import type { ApiFailure } from '../../../../_api/admin-call';

/** Why an action did not happen, in the few words the screens have for it. */
export type Failure =
  /** Signed out, or the account changed, since the page was drawn. */
  | { kind: 'signed_out' }
  /** The person may no longer do this: a role was taken away since the page was drawn. */
  | { kind: 'forbidden' }
  | { kind: 'gone' }
  /** The API said no for a reason of the course's state (409). */
  | { kind: 'conflict' }
  /** The library no longer offers something the author added. Null: which one is not known. */
  | { kind: 'not_in_library'; title: string | null }
  /** No answer came, so the change may or may not have been saved. */
  | { kind: 'unreachable' }
  | { kind: 'failed'; requestId: string | null };

/** Every reason but the one that only a save of the modules has. */
export function failureOf(failure: ApiFailure): Exclude<Failure, { kind: 'not_in_library' }> {
  switch (failure.kind) {
    case 'signed_out':
    case 'account':
      return { kind: 'signed_out' };
    case 'forbidden':
      return { kind: 'forbidden' };
    case 'not_found':
      return { kind: 'gone' };
    case 'conflict':
      return { kind: 'conflict' };
    case 'unavailable':
      return { kind: 'unreachable' };
    case 'error':
    case 'unreadable':
      return { kind: 'failed', requestId: failure.requestId };
    default:
      return { kind: 'failed', requestId: null };
  }
}
