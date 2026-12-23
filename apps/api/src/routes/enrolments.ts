import { Enrolment, EnrolmentParams } from '@open-lms/contracts';
import { enrolByHand, removeByHand, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { noSuchCourse, toEnrolment } from './course-shapes.js';

const ACCESS = 'enrolments.manage';
const PATH = '/courses/:courseId/enrolments/:userId';

const HELD_BY = {
  held_by_rule:
    'An enrolment rule keeps this person enrolled. Change the rule, or the group or unit they are in.',
  held_by_path:
    'A learning path keeps this person enrolled. Change the path, or who it is given to.',
};

const notRemoved = (status: 'not_enrolled' | keyof typeof HELD_BY): ApiError =>
  status === 'not_enrolled'
    ? new ApiError('not_found', 'This person is not enrolled in this course')
    : new ApiError('conflict', HELD_BY[status]);

export function registerEnrolmentRoutes(api: Api, db: () => Database): void {
  /** Enrols one person into one course. Asking again changes nothing. */
  api.route({
    method: 'put',
    path: PATH,
    access: ACCESS,
    params: EnrolmentParams,
    response: Enrolment,
    handler: async ({ principal, params, requestId }) => {
      const result = await enrolByHand(db(), actorOf(principal, requestId), params);
      if (result.status === 'enrolled') {
        return toEnrolment(result.enrolment);
      }
      if (result.status === 'course_not_found') {
        throw noSuchCourse();
      }
      throw result.status === 'person_not_found'
        ? new ApiError('not_found', 'There is no such person')
        : new ApiError('conflict', 'This person is deactivated and cannot be enrolled');
    },
  });

  /**
   * Takes the course away from the person. What they did, and a completion, stay recorded.
   * While an enrolment rule or a learning path covers them they stay enrolled: the answer then has
   * `byHand` false.
   */
  api.route({
    method: 'delete',
    path: PATH,
    access: ACCESS,
    params: EnrolmentParams,
    response: Enrolment,
    handler: async ({ principal, params, requestId }) => {
      const result = await removeByHand(db(), actorOf(principal, requestId), params);
      if ('enrolment' in result) {
        return toEnrolment(result.enrolment);
      }
      throw notRemoved(result.status);
    },
  });
}
