import type { Failure } from '../_actions/outcome';

/** One item is in the way of the whole save, so its name is what helps. */
export const notInLibrary = (title: string | null): string =>
  `${title ? `“${title}”` : 'An item you added'} is no longer in the library.`;

/** Why an action did not happen, as one plain sentence. `conflict` is worded per action. */
export function failureText(failure: Failure, conflict: string): string {
  switch (failure.kind) {
    case 'signed_out':
      return 'Your session has ended. Reload the page to sign in again.';
    case 'forbidden':
      return 'You can no longer do this. Your roles may have changed. Reload to see what you can do.';
    case 'gone':
      return 'This course no longer exists. It may have been deleted.';
    case 'conflict':
      return conflict;
    case 'not_in_library':
      return `${notInLibrary(failure.title)} Take it out of the course, then try again.`;
    case 'unreachable':
      return 'The LMS could not be reached, so this may not have been saved. Check, then try again.';
    default:
      return failure.requestId
        ? `Something went wrong on our side. Try again. Reference ${failure.requestId}.`
        : 'Something went wrong on our side. Try again.';
  }
}

export const CONFLICTS = {
  publish:
    'This course cannot be published yet. It needs something that can be opened, and a video needs its length.',
  change:
    'This change was refused. The type cannot change once people have started the course, and a published video needs its length. Reload to see the course as it is now.',
} as const;
