import { ContextLaunchResponse, CourseParams, type ErrorCode } from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import {
  issueContextLaunch,
  type ContextLaunchRefusal,
  type ContextLaunchSettings,
} from '../modules/context/context-launch.js';
import { noSuchCourse } from './course-shapes.js';
import { REFUSED as COURSE_REFUSED } from './learning-refusals.js';

const REFUSED: Record<ContextLaunchRefusal, () => ApiError> = {
  ...COURSE_REFUSED,
  not_found: noSuchCourse,
  'internal-only': () =>
    new ApiError('launch_unavailable', 'Coaches and roleplays are not available on this install'),
};

const ERRORS: readonly ErrorCode[] = [
  'not_found',
  'not_enrolled',
  'course_not_published',
  'conflict',
  'launch_unavailable',
];

/** Registered only when a launch signing key is set: without one the feature is off. */
export function registerContextLaunchRoutes(
  api: Api,
  db: () => Database,
  settings: ContextLaunchSettings,
): void {
  /**
   * Starts my attempt at a coach or roleplay course, and says what opens it: the address for
   * the course page's iframe, and my context packet, signed for that item.
   */
  api.route({
    method: 'post',
    path: '/me/courses/:courseId/context-launch',
    access: 'signed-in',
    params: CourseParams,
    response: ContextLaunchResponse,
    errors: ERRORS,
    handler: async ({ principal, params, log }) => {
      const result = await issueContextLaunch(db(), settings, {
        organisationId: principal.organisationId,
        userId: principal.id,
        courseId: params.courseId,
        now: new Date(),
        log,
      });
      if (result.status === 'refused') {
        throw REFUSED[result.reason]();
      }
      const { launchId, launchUrl, signedPacket } = result;
      return { launchId, launchUrl, signedPacket };
    },
  });
}
