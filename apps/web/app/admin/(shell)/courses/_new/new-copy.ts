import { notInLibrary } from '../_copy/reasons';
import type { Step } from './steps';
import type { SaveProblem } from './useSaveCourse';

export const STEP_NAME: Readonly<Record<Step, string>> = {
  details: 'Details',
  content: 'Content',
  preview: 'Preview and publish',
};

export const stepCount = (at: number, of: number): string => `Step ${at} of ${of}`;

export const NEW_COPY = {
  draftFirst: 'The course is saved as a draft first.',
  steps: 'Steps',
  detailsTitle: 'Name your course',
  detailsLead: 'You can change all of this later.',
  cancel: 'Cancel',
  back: 'Back',
  toContent: 'Next: add content',
  toPreview: 'Next: preview',
  editDetails: 'Edit details',
  editContent: 'Edit content',
  draft: { full: 'Save as draft', short: 'Save draft' },
  publish: { full: 'Publish course', short: 'Publish' },
  leaveTitle: 'Leave without saving?',
  leaveBody: 'What you typed for this course is not saved yet, and it will be lost.',
  leaveMadeBody:
    'The course is in your list as a draft. What you changed since then is not saved, and it will be lost.',
  leave: 'Leave',
  stay: 'Stay here',
  possiblySaved:
    'This course may already be in your list as a draft. Saving again goes on with that one.',
  halfSaved: 'This course is in your list as a draft. Saving again goes on with that one.',
  viewCourses: 'View courses',
  restored: 'Your unfinished course is back as you left it.',
  startAgain: 'Start again',
  openCourses: 'Open your courses in a new tab',
  needsContent:
    'Add a page, PDF, video or package before you publish. You can save the course as a draft now.',
  needsLength:
    'Give each video its length before you publish. You can save the course as a draft now.',
} as const;

type NotSaved = Extract<SaveProblem, { kind: 'refused' }>;

const isLost = ({ problem }: NotSaved): boolean =>
  problem.kind === 'unreachable' || problem.kind === 'failed';

/** Why what is in the course was not saved, when the course itself is there already. */
function contentFailed(failed: NotSaved): string {
  switch (failed.problem.kind) {
    case 'signed_out':
      return 'The course is saved as a draft, but not what is in it: your session has ended. Sign in again in another tab, then try again here.';
    case 'forbidden':
      return 'The course is saved as a draft, but not what is in it: you can no longer change courses. Your roles may have changed.';
    case 'not_in_library':
      return `The course is saved as a draft, but not what is in it. ${notInLibrary(failed.problem.title)} Go back, take it out, then try again.`;
    default:
      return isLost(failed)
        ? 'The course is saved as a draft, but maybe not what is in it. Try again: it goes on with the same course, and adds nothing twice.'
        : 'The course is saved as a draft, but what is in it was refused. Check the modules and items, then try again.';
  }
}

/** Why the course was not saved. Nothing here asks for a reload: that would lose what was typed. */
export function saveFailed(failed: NotSaved): string {
  if (failed.made) {
    return contentFailed(failed);
  }
  switch (failed.problem.kind) {
    case 'signed_out':
      return 'Your session has ended. Sign in again in another tab, then try again here. What you typed is still here.';
    case 'forbidden':
      return 'You can no longer add courses. Your roles may have changed.';
    case 'conflict':
      return 'This course could not be added as it is. Check the details and the content, then try again.';
    case 'gone':
      return 'Someone deleted the draft of this course. Save again to make a new one. What you typed is still here.';
    default:
      return 'Something went wrong, and the course may already be in your list as a draft. Try again: if it is there, saving goes on with that one.';
  }
}

/** Whether the course may be there although no good answer came. */
export const maybeSaved = (failed: NotSaved): boolean => !failed.made && isLost(failed);
