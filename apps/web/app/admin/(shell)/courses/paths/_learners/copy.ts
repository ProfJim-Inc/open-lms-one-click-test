import type { ListProblem } from '../../../../_list/problem';

export const COPY = {
  title: 'Learners',
  intro: 'Who has this path, how far they are, and who is late.',
  show: 'Which learners to show',
  all: 'Everyone',
  overdue: 'Overdue',
  noDue: 'No due date',
  table: 'Learners on this path',
  pages: 'Pages of learners',
  emptyTitle: 'Nobody has this path yet',
  emptyBody: 'Progress shows here once it is assigned.',
  noneLateTitle: 'Nobody is late',
  noneLateBody: 'Everyone with a due date is done or still has time.',
} as const;

export function learnersProblem(problem: ListProblem): string {
  switch (problem.kind) {
    case 'session':
      return 'Your session has changed. Reload the page to sign in again.';
    case 'forbidden':
      return 'You can no longer see who is on this path. Your roles may have changed.';
    case 'unavailable':
      return 'The LMS could not be reached, so learners are not shown. Check your connection, then reload.';
    default:
      return problem.kind === 'error' && problem.requestId
        ? `Learners could not be shown. Reload the page. Reference ${problem.requestId}.`
        : 'Learners could not be shown. Reload the page.';
  }
}
