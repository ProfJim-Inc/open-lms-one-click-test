import {
  CourseParams,
  CourseProgress,
  CourseProgressQuery,
  PersonCourseList,
  PersonParams,
  ReportCourseList,
  ReportCourseListQuery,
} from '@open-lms/contracts';
import {
  countCourseProgress,
  listCourseLearners,
  listPersonCourses,
  unitVisible,
  type Database,
  type EnrolmentKey,
  type EnrolmentProgress,
  type Page,
  type UnitScope,
} from '@open-lms/db';
import { decodeCursor, encodeCursor } from '../cursor.js';
import { ApiError } from '../errors.js';
import { overUnits, type Api } from '../http/route.js';
import { NO_SUCH_PERSON } from '../people/answer.js';
import { coursePage } from './course-page.js';
import {
  EnrolmentListKey,
  iso,
  isoOrNull,
  noSuchCourse,
  toAttemptProgressOrNull,
} from './course-shapes.js';
import { noUnit } from './org-tree-answers.js';
import { withScores } from './reported-scores.js';

// Someone who holds it over a unit reads about the people in it and below it, and nobody else:
// no name, no count and no course that only others have.
const ACCESS = overUnits('progress.read');

async function reportPage(
  db: Database,
  scope: UnitScope,
  { unit, ...query }: ReportCourseListQuery,
) {
  if (unit !== undefined && !(await unitVisible(db, scope, unit))) {
    throw noUnit();
  }
  const { items, nextCursor } = await coursePage(db, scope.organisationId, query, scope);
  const ids = items.map((course) => course.id);
  const countsOf = await countCourseProgress(db, scope, ids, unit);
  return { items: items.map((course) => ({ ...course, ...countsOf(course.id) })), nextCursor };
}

const toProgress = <T extends EnrolmentProgress>(item: T) => ({
  ...item,
  enrolledAt: iso(item.enrolledAt),
  removedAt: isoOrNull(item.removedAt),
  completedAt: isoOrNull(item.completedAt),
  attempt: toAttemptProgressOrNull(item.attempt),
});

async function progressPage<T extends EnrolmentProgress>(
  db: Database,
  { organisationId }: UnitScope,
  { items, next }: Page<T, EnrolmentKey>,
) {
  const scored = await withScores(db, organisationId, items.map(toProgress));
  return { items: scored, nextCursor: encodeCursor(next) };
}

function registerCourseReports(api: Api, db: () => Database): void {
  /**
   * The courses to report on, each with how many learn it and completed it, for people who read
   * progress but do not manage courses.
   */
  api.route({
    method: 'get',
    path: '/progress/courses',
    access: ACCESS,
    query: ReportCourseListQuery,
    response: ReportCourseList,
    // The response shape keeps only what a progress reader may see of a course.
    handler: ({ scope, query }) => reportPage(db(), scope, query),
  });

  /** Everyone ever enrolled in a course and how far they are. Reports and certificates read it. */
  api.route({
    method: 'get',
    path: '/progress/courses/:courseId/learners',
    access: ACCESS,
    params: CourseParams,
    query: CourseProgressQuery,
    response: CourseProgress,
    handler: async ({ scope, params, query }) => {
      const page = await listCourseLearners(db(), {
        scope,
        courseId: params.courseId,
        after: decodeCursor(EnrolmentListKey, query.cursor),
        limit: query.limit,
      });
      if (!page) {
        throw noSuchCourse();
      }
      return progressPage(db(), scope, page);
    },
  });
}

function registerPersonReport(api: Api, db: () => Database): void {
  /** Every course one person is or was enrolled in and how far they are, newest first. */
  api.route({
    method: 'get',
    path: '/progress/people/:id/courses',
    access: ACCESS,
    params: PersonParams,
    query: CourseProgressQuery,
    response: PersonCourseList,
    errors: ['not_found'],
    handler: async ({ scope, params, query }) => {
      const page = await listPersonCourses(db(), {
        scope,
        userId: params.id,
        after: decodeCursor(EnrolmentListKey, query.cursor),
        limit: query.limit,
      });
      if (!page) {
        throw new ApiError('not_found', NO_SUCH_PERSON);
      }
      return progressPage(db(), scope, page);
    },
  });
}

export function registerProgressReportRoutes(api: Api, db: () => Database): void {
  registerCourseReports(api, db);
  registerPersonReport(api, db);
}
