import type { Failure } from '../../_actions/outcome';

export const PICK_COPY = {
  search: 'Search the library',
  list: 'Library items',
  add: 'Add',
  added: 'Added',
  more: 'Show more',
  loading: 'Loading the library.',
  none: 'Nothing found. Try another word, or add a new link.',
  empty: 'Nothing in the library yet. Add a new link instead.',
  retry: 'Try again',
} as const;

/** Why the library could not be searched. Nothing is saved by a search, so nothing is lost. */
export function findFailed(failure: Failure): string {
  switch (failure.kind) {
    case 'signed_out':
      return 'Your session has ended. Reload the page to sign in again.';
    case 'forbidden':
      return 'You can no longer see the library. Your roles may have changed.';
    case 'unreachable':
      return 'The LMS could not be reached. Check your connection, then try again.';
    default:
      return 'The library could not be loaded.';
  }
}
