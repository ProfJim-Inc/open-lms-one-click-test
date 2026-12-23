import { MAX_PATH_COURSES } from '@open-lms/contracts';
import type { OrderResult } from '../_actions/paths';
import { pathFailure } from '../_copy/reasons';

export const PATH_COPY = {
  details: 'Learning path details',
  noDescription: 'No description.',
  editDetails: 'Edit details',
  pathActions: 'Actions for this path',
  deletePath: 'Delete path',
  deleteGiven: 'Take it from everyone first.',
  assigned: 'Assigned',
  notAssigned: 'Not assigned',
  courses: 'Courses',
  list: 'Courses of this path, in order',
  add: 'Add courses',
  steps: 'How to set up this path',
  choose: 'Choose the courses',
  addHint: 'People take them in the order you put them in.',
  order: 'Put them in order',
  assign: 'Assign it, with a due date if you want one',
  draft: 'Draft',
  draftHint: 'Learners do not see it until it is published.',
  hidden: 'Learners do not see this path until one of its courses is published.',
  up: 'Move up',
  down: 'Move down',
  remove: 'Remove from path',
  removeConfirm: 'Remove',
} as const;

export const actionsFor = (title: string): string => `Actions for ${title}`;
export const movedText = (title: string, place: number, count: number): string =>
  `${title} is now ${place} of ${count}.`;
export const removedText = (title: string): string => `${title} is no longer in this path.`;
export const addedText = (count: number): string =>
  count === 1 ? '1 course added.' : `${count} courses added.`;
export const removeTitle = (title: string): string => `Remove ${title} from this path?`;
export const REMOVE_BODY =
  'People who have the course only through this path can no longer open it. What they did so far is kept.';

const FULL = `A path can hold up to ${MAX_PATH_COURSES} courses. Take one out first, or start a second path.`;
const GIVEN =
  'This path is assigned to people, so only someone who may enroll them can change its courses. Ask an admin.';

/** Why the courses stayed as they were. */
export function orderProblem(result: Exclude<OrderResult, { kind: 'saved' }>): string {
  switch (result.kind) {
    case 'full':
      return FULL;
    case 'given':
      return GIVEN;
    case 'course_gone':
      return 'One of these courses no longer exists. Reload the page to see the path as it is now.';
    default:
      return pathFailure(result);
  }
}
