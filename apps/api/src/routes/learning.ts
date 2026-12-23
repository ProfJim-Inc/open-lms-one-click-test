import {
  AttemptParams,
  AttemptProgress,
  CourseParams,
  MyCourse,
  MyCourseList,
  MyProgress,
  PageQuery,
  ProgressReportBody,
} from '@open-lms/contracts';
import {
  confirmCompletion,
  findMyCourse,
  listMyCourses,
  summariseMyCourses,
  reportProgress,
  type AttemptResult,
  type Database,
} from '@open-lms/db';
import { decodeCursor, encodeCursor } from '../cursor.js';
import { type Api } from '../http/route.js';
import { type LtiContext } from '../lti/context.js';
import { type ScormContent } from '../scorm/launch.js';
import { EnrolmentListKey, noSuchCourse, toAttemptProgress, toMyCourse } from './course-shapes.js';
import { courseTool, progressTool, listMyCoursesTool } from './course-tools.js';
import { registerLaunch } from './learning-launch.js';
import { REFUSED } from './learning-refusals.js';
import { registerMyOutline } from './my-outline.js';
import { registerMySummary } from './my-summary.js';

// Every route here is about the signed-in person: no person id is ever read from the request.
const ACCESS = 'signed-in';

function progressOf(result: AttemptResult): AttemptProgress {
  if (result.status !== 'ok') {
    throw REFUSED[result.status]();
  }
  return toAttemptProgress(result.attempt);
}

function registerMyCourses(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: '/me/courses',
    access: ACCESS,
    query: PageQuery,
    response: MyCourseList,
    mcp: listMyCoursesTool,
    handler: async ({ principal, query }) => {
      const page = await listMyCourses(db(), {
        organisationId: principal.organisationId,
        userId: principal.id,
        after: decodeCursor(EnrolmentListKey, query.cursor),
        limit: query.limit,
      });
      return { items: page.items.map(toMyCourse), nextCursor: encodeCursor(page.next) };
    },
  });

  /** One of my courses before I open it. It only reads: nothing starts and nothing completes. */
  api.route({
    method: 'get',
    path: '/me/courses/:courseId',
    access: ACCESS,
    params: CourseParams,
    response: MyCourse,
    mcp: courseTool,
    handler: ({ principal, params }) => readMyCourse(db(), principal, params.courseId),
  });
}

async function readMyCourse(
  db: Database,
  principal: { id: string; organisationId: string },
  courseId: string,
) {
  const result = await findMyCourse(db, {
    organisationId: principal.organisationId,
    userId: principal.id,
    courseId,
  });
  if (result.status !== 'found') {
    throw result.status === 'not_found' ? noSuchCourse() : REFUSED[result.status]();
  }
  return toMyCourse(result.course);
}

function registerMyProgress(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: '/me/progress',
    access: ACCESS,
    query: CourseParams.partial(),
    response: MyProgress,
    mcp: progressTool,
    handler: async ({ principal, query }) => {
      if (!query.courseId) {
        return summariseMyCourses(db(), {
          organisationId: principal.organisationId,
          userId: principal.id,
        });
      }
      const { course, state, completedAt, attempt } = await readMyCourse(
        db(),
        principal,
        query.courseId,
      );
      return { courseId: course.id, state, completedAt, attempt };
    },
  });
}

function registerAttempt(api: Api, db: () => Database): void {
  /** The video player's heartbeat. The body can claim play time, never progress or completion. */
  api.route({
    method: 'post',
    path: '/me/attempts/:attemptId/progress',
    access: ACCESS,
    params: AttemptParams,
    body: ProgressReportBody,
    response: AttemptProgress,
    handler: async ({ principal, params, body }) =>
      progressOf(
        await reportProgress(db(), {
          ...body,
          organisationId: principal.organisationId,
          userId: principal.id,
          attemptId: params.attemptId,
        }),
      ),
  });

  /** "I have finished this", for a course whose rule is the learner's confirmation. */
  api.route({
    method: 'post',
    path: '/me/attempts/:attemptId/complete',
    access: ACCESS,
    params: AttemptParams,
    response: AttemptProgress,
    handler: async ({ principal, params }) =>
      progressOf(
        await confirmCompletion(db(), {
          organisationId: principal.organisationId,
          userId: principal.id,
          attemptId: params.attemptId,
        }),
      ),
  });
}

export function registerLearningRoutes(
  api: Api,
  db: () => Database,
  lti: () => LtiContext,
  scorm?: ScormContent,
): void {
  registerMyCourses(api, db);
  registerMyProgress(api, db);
  registerMySummary(api, db);
  registerMyOutline(api, db);
  registerLaunch(api, db, lti, scorm);
  registerAttempt(api, db);
}
