import type { Failure } from '../_actions/outcome';
import { notInLibrary } from '../_copy/reasons';
import { quoted } from './editor-copy';
import type { Clashes } from './merge';

const NAMED = 3;

function namesOf(names: readonly string[]): string {
  const more = names.length - NAMED;
  const first = names.slice(0, NAMED).map(quoted).join(', ');
  return more > 0 ? `${first} and ${more} more` : first;
}

/** What both sides changed, by name where that is known. */
function aboutBoth({ shown, gone }: Clashes): string {
  const lost = gone.length > 0 ? `They removed ${namesOf(gone)}, which you had changed.` : '';
  const kept =
    shown.length > 0 ? `They also changed or removed ${namesOf(shown)}, and yours is shown.` : '';
  return (
    [lost, kept].filter(Boolean).join(' ') ||
    'Where you both changed the same thing, yours is shown.'
  );
}

/** Said wherever someone else's changes came in while a course was being changed. */
export const mergedText = (clashes: Clashes): string =>
  `Someone else changed this course in the meantime. Their changes are here now with yours, and yours are not saved yet. ${aboutBoth(clashes)} Look it over, then save again.`;

export const CONTENT_COPY = {
  title: 'Content',
  lead: 'In the order learners see it.',
  live: 'This course is published, so learners get what you change as soon as you save it.',
  restored: 'What you changed and did not save is back as you left it.',
  restoredSent:
    'What you changed is back as you left it. Your last save got no answer, so it may be saved already. Save again: nothing is added twice.',
  undo: 'Undo my changes',
  save: 'Save changes',
  cancel: 'Cancel',
  leaveTitle: 'Leave without saving?',
  leaveBody: 'What you changed here is not saved yet, and it will be lost.',
  leaveSavingTitle: 'Leave while it is being saved?',
  leaveSavingBody: 'If you leave now, you will not see whether your changes were saved.',
  leave: 'Leave',
  stay: 'Stay here',
  fixedTitle: 'This course stays in one part',
  fixedBody:
    'It was made before courses had modules, and people may be in the middle of it. Make a new course to use modules.',
  back: 'Back to the course',
} as const;

/** Why the modules were not saved. Nothing here asks for a reload: what was changed stays. */
export function contentFailure(failure: Failure, isLive: boolean): string {
  switch (failure.kind) {
    case 'signed_out':
      return 'Your session has ended. Sign in again in another tab, then save again here. What you changed is still here.';
    case 'forbidden':
      return 'You can no longer change this course. Your roles may have changed.';
    case 'gone':
      return 'This course is no longer there. Someone may have deleted it.';
    case 'conflict':
      return isLive
        ? 'This was refused. A published course needs something to open, and each video in it needs its length. Put that right, then save again.'
        : 'This was refused. Check the modules and items, then save again.';
    case 'not_in_library':
      return `${notInLibrary(failure.title)} Nothing was saved. Take it out of the course, then save again.`;
    case 'unreachable':
      return 'No answer came back, so your changes may be saved or not. Save again: nothing is added twice.';
    default:
      return 'Something went wrong on our side, and your changes may not be saved. Save again: nothing is added twice.';
  }
}
