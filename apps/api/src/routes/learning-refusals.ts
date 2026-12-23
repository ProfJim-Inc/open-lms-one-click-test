import { type AttemptRefusal, type LaunchRefusal } from '@open-lms/db';
import { ApiError } from '../errors.js';

/** What a learner is told when a course or an attempt of theirs cannot be used. */
export const REFUSED: Record<LaunchRefusal | AttemptRefusal, () => ApiError> = {
  not_found: () => new ApiError('not_found', 'There is nothing of yours at this address'),
  not_enrolled: () => new ApiError('not_enrolled', 'You are not enrolled in this course'),
  not_published: () =>
    new ApiError('course_not_published', 'This course is not available right now'),
  deactivated: () => new ApiError('deactivated', 'This account is deactivated'),
  wrong_rule: () => new ApiError('conflict', 'This course is not completed this way'),
  changed: () => new ApiError('conflict', 'The course changed just now. Try again.'),
  item_not_found: () => new ApiError('not_found', 'There is no such item in this course'),
  wrong_kind: () => new ApiError('conflict', 'This course is not opened this way'),
  superseded: () =>
    new ApiError('launch_superseded', 'This course was opened again, so this player stops here'),
};
