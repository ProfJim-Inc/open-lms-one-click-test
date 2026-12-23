import { MAX_DUE_DAYS } from '@open-lms/contracts';
import type { ListProblem } from '../../../../_list/problem';
import type { AssignPathResult, ChangeDueResult } from '../_actions/paths';
import { pathFailure } from '../_copy/reasons';

export const COPY = {
  title: 'Assigned to',
  intro: 'People who join a group or team later get the path too.',
  list: 'Who has this path',
  empty: 'Nobody has this path yet.',
  addFirst: 'Add a course first, then assign the path.',
  open: 'Assign',
  heading: 'Assign this path',
  who: 'Who gets it',
  person: 'One person',
  audience: 'A group or team',
  everyone: 'Everyone in the organisation',
  pickPerson: 'Person',
  nobody: 'Choose who gets the path.',
  below: 'Include the teams below it',
  due: 'Due date',
  none: 'No due date',
  fixed: 'On a date',
  relative: 'A number of days after each person gets it',
  date: 'Date',
  dateWrong: 'Choose a date from today on. A day ends at midnight UTC.',
  days: 'Days',
  daysWrong: `Use a whole number from 1 to ${MAX_DUE_DAYS}.`,
  cancel: 'Cancel',
  save: 'Assign',
  saving: 'Assigning',
  change: 'Change due date',
  changeSave: 'Save due date',
  changing: 'Saving',
  changeNote: 'The new due date counts for everyone who has the path this way.',
  remove: 'Remove',
  personCaption: 'Person',
  group: 'Group',
  teamBelow: 'Team, with the teams below it',
  teamAlone: 'Team, without the teams below it',
  everyoneName: 'Everyone',
  everyoneCaption: 'All people in your organisation',
  more: 'There are more than can be shown here.',
} as const;

const CONFLICT =
  'They have this path already with another due date, their account is deactivated, or another change was being made. Check the list, then try again.';

export const showAll = (count: number): string => `Show all ${count}`;
export const actionsFor = (name: string): string => `Actions for ${name}`;
export const assignedText = (name: string, created: boolean): string =>
  created ? `${name} now has this path.` : `${name} had this path already, so nothing changed.`;
export const changedText = (name: string): string => `The due date for ${name} is changed.`;
export const removedText = (name: string): string => `${name} no longer has this path.`;
export const removeTitle = (name: string): string => `Take this path from ${name}?`;
export const REMOVE_BODY =
  'Courses they have only through this path can no longer be opened. What they did so far is kept.';
export const changeTitle = (name: string): string => `Due date for ${name}`;

type Refused =
  Exclude<AssignPathResult, { kind: 'assigned' }> | Exclude<ChangeDueResult, { kind: 'done' }>;

export function saveFailed(result: Refused): string {
  switch (result.kind) {
    case 'past':
      return COPY.dateWrong;
    case 'target_gone':
      return 'This person, group or team, or the path, no longer exists. Choose another one.';
    case 'unreachable':
      return 'No answer came, so this may or may not be saved. It is safe to try again.';
    default:
      return pathFailure(result, CONFLICT);
  }
}

export function assignedProblem(problem: ListProblem): string {
  switch (problem.kind) {
    case 'session':
      return 'Your session has changed. Reload the page to sign in again.';
    case 'forbidden':
      return 'You can no longer see who has this path. Your roles may have changed.';
    case 'unavailable':
      return 'The LMS could not be reached, so who has this path is not shown. Check your connection, then reload.';
    default:
      return problem.kind === 'error' && problem.requestId
        ? `Who has this path could not be shown. Reload the page. Reference ${problem.requestId}.`
        : 'Who has this path could not be shown. Reload the page.';
  }
}
