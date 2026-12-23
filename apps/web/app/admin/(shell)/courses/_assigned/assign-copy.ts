import type { EnrolmentRuleDryRun } from '@open-lms/contracts';
import type { ListProblem } from '../../../_list/problem';
import type { Audience } from '../_actions/assign';
import type { Failure } from '../_actions/outcome';
import { failureText } from '../_copy/reasons';
import { people } from '../_enrol/enrol-copy';

export const ASSIGN_COPY = {
  title: 'Assigned to',
  intro: 'People who join later get it too.',
  list: 'Groups and teams with this course',
  empty: 'No group or team has this course yet.',
  open: 'Assign',
  heading: 'Assign to a group or team',
  field: 'Group or team',
  choose: 'Choose a group or team',
  search: 'Search groups and teams',
  hint: 'Type part of its name.',
  searchFailed: 'Groups and teams could not be searched just now. Try again.',
  below: 'Include the teams below it',
  counting: 'Counting people',
  retry: 'Try again',
  cancel: 'Cancel',
  save: 'Assign',
  saving: 'Assigning',
  remove: 'Remove',
  group: 'Group',
  teamBelow: 'Team, with the teams below it',
  teamAlone: 'Team, without the teams below it',
  everyone: 'Everyone',
  everyoneCaption: 'All people in your organisation',
  more: 'There are more than can be shown here.',
} as const;

const MANY_CHANGES = 'Another change was being made at that moment. Try again.';

/** The line under a choice: what it is and how big, or where it sits. */
export function describe(audience: Audience): string {
  if (audience.kind === 'group') {
    return `Group, ${people(audience.memberCount)}`;
  }
  const kind = audience.unitKind === 'team' ? 'Team' : 'Division';
  return audience.path === '' ? kind : `${kind} in ${audience.path}`;
}

/** What assigning would do now, before it is done. */
export function countText({ people: all, alreadyEnrolled, wouldEnrol }: EnrolmentRuleDryRun) {
  if (all === 0) {
    return 'Nobody is in it yet. People get this course when they join.';
  }
  if (wouldEnrol === 0) {
    return all === 1
      ? 'The 1 person in it has this course already.'
      : `All ${all} people in it have this course already.`;
  }
  const now = `${people(wouldEnrol)} will get this course.`;
  return alreadyEnrolled === 0
    ? now
    : `${now} ${alreadyEnrolled} more ${alreadyEnrolled === 1 ? 'has' : 'have'} it already.`;
}

export const showAllText = (count: number): string => `Show all ${count}`;

export const assignedText = (name: string, created: boolean): string =>
  created ? `${name} now has this course.` : `${name} had this course already, so nothing changed.`;

export const removeTitle = (name: string): string => `Take this course from ${name}?`;
export const removeBody = (name: string): string =>
  `People who have it only through ${name} can no longer open it. What they did so far is kept.`;
export const removedText = (name: string): string => `${name} no longer has this course.`;

const GONE = 'This group or team, or the course, no longer exists. Choose another one.';

export function countFailed(failure: Failure): string {
  if (failure.kind === 'gone') {
    return GONE;
  }
  return failure.kind === 'unreachable'
    ? 'The LMS could not be reached, so people could not be counted.'
    : failureText(failure, MANY_CHANGES);
}

export function assignFailed(failure: Failure): string {
  if (failure.kind === 'gone') {
    return GONE;
  }
  // A large group can take longer than the wait for an answer. Asking twice makes no second rule.
  return failure.kind === 'unreachable'
    ? 'No answer came, so this may or may not be saved. It is safe to try again.'
    : failureText(failure, MANY_CHANGES);
}

export const removeFailed = (failure: Failure): string =>
  failure.kind === 'gone'
    ? 'It was taken away already, or the course was deleted.'
    : failureText(failure, MANY_CHANGES);

export function assignedProblem(problem: ListProblem): string {
  switch (problem.kind) {
    case 'session':
      return 'Your session has changed. Reload the page to sign in again.';
    case 'forbidden':
      return 'You can no longer see which groups and teams have this course. Your roles may have changed.';
    case 'unavailable':
      return 'The LMS could not be reached, so groups and teams are not shown. Check your connection, then reload.';
    default:
      return problem.kind === 'error' && problem.requestId
        ? `Groups and teams could not be shown. Reload the page. Reference ${problem.requestId}.`
        : 'Groups and teams could not be shown. Reload the page.';
  }
}
