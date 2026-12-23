import type { LozengeTone } from '@open-lms/maker-ui';
import type { ListProblem } from '../_list/load';
import type { LearnerStatus } from './model';

export const LEARNERS_COPY = {
  title: 'Learners',
  intro:
    'Everyone enrolled in this course now or before, first enrolled first, with how far they are.',
  table: 'Learners of this course',
  pages: 'Pages of learners',
  emptyTitle: 'Nobody is enrolled yet',
  emptyCanEnrol: 'Enrol people, and their progress shows here.',
  emptyReadOnly: 'Progress shows here once people are enrolled.',
  hidden:
    'Your role manages courses. Admins enrol people, and admins and managers see who is enrolled and how far they are.',
  remove: 'Remove',
  enrolAgain: 'Enrol again',
  removed: 'Removed',
  alreadyRemoved: 'This person was no longer enrolled, or the course was deleted.',
  keptByRule:
    'An enrolment rule or a learning path gives them this course. To remove them, change the rule, who has the path, or the group or team they are in.',
  // The API gives one code for both.
  notRemoved:
    'Either an enrolment rule or a learning path gives them this course, or another change was being made at that moment. Try again, and if they stay, change the rule, who has the path, or the group or team they are in.',
  removeBody:
    'They can no longer open the course. What they did so far is kept, and comes back if you enrol them again.',
} as const;

export const STATUS_TONE: Readonly<Record<LearnerStatus, LozengeTone>> = {
  completed: 'success',
  in_progress: 'info',
  not_started: 'neutral',
};

export const learnersCount = (count: number): string =>
  count === 1 ? '1 learner on this page' : `${count} learners on this page`;

export const removeTitle = (name: string, course: string): string =>
  `Remove ${name} from ${course}?`;

export function learnersProblem(problem: ListProblem): string {
  switch (problem.kind) {
    case 'session':
      return 'Your session has changed. Reload the page to sign in again.';
    case 'forbidden':
      return 'You can no longer see who is enrolled. Your roles may have changed.';
    case 'unavailable':
      return 'The LMS could not be reached, so learners are not shown. Check your connection, then reload.';
    default:
      return problem.kind === 'error' && problem.requestId
        ? `Learners could not be shown. Reload the page. Reference ${problem.requestId}.`
        : 'Learners could not be shown. Reload the page.';
  }
}
