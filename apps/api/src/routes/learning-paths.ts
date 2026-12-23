import { z } from 'zod';
import {
  CreatePathBody,
  LearningPath,
  PathList,
  PathListQuery,
  PathParams,
  SetPathCoursesBody,
  UpdatePathBody,
} from '@open-lms/contracts';
import {
  createPath,
  deletePath,
  findPath,
  listPaths,
  setPathCourses,
  updatePath,
  type Database,
  type PathCoursesResult,
} from '@open-lms/db';
import { decodeCursor, encodeCursor } from '../cursor.js';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { CourseListKey } from './course-shapes.js';
import { noSuchPath, toPath, toSummary } from './path-shapes.js';

const ACCESS = 'courses.manage';
const PATHS = '/learning-paths';
const ONE = `${PATHS}/:pathId`;

function registerCreateAndList(api: Api, db: () => Database): void {
  api.route({
    method: 'post',
    path: PATHS,
    access: ACCESS,
    body: CreatePathBody,
    response: LearningPath,
    status: 201,
    handler: async ({ principal, requestId, body }) =>
      toPath(await createPath(db(), actorOf(principal, requestId), body)),
  });

  /** Every path of the organisation, by title. */
  api.route({
    method: 'get',
    path: PATHS,
    access: ACCESS,
    query: PathListQuery,
    response: PathList,
    handler: async ({ principal, query: { cursor, ...filter } }) => {
      const page = await listPaths(db(), {
        ...filter,
        organisationId: principal.organisationId,
        after: decodeCursor(CourseListKey, cursor),
      });
      return { items: page.items.map(toSummary), nextCursor: encodeCursor(page.next) };
    },
  });
}

function registerOne(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: ONE,
    access: ACCESS,
    params: PathParams,
    response: LearningPath,
    errors: ['not_found'],
    handler: async ({ principal, params }) => {
      const path = await findPath(db(), principal.organisationId, params.pathId);
      if (!path) {
        throw noSuchPath();
      }
      return toPath(path);
    },
  });

  api.route({
    method: 'patch',
    path: ONE,
    access: ACCESS,
    params: PathParams,
    body: UpdatePathBody,
    response: LearningPath,
    errors: ['not_found'],
    handler: async ({ principal, requestId, params, body }) => {
      const path = await updatePath(db(), actorOf(principal, requestId), params.pathId, body);
      if (!path) {
        throw noSuchPath();
      }
      return toPath(path);
    },
  });
}

function registerDelete(api: Api, db: () => Database): void {
  /** Only a path that is given to nobody: the learners' record of it goes too. */
  api.route({
    method: 'delete',
    path: ONE,
    access: ACCESS,
    params: PathParams,
    response: z.null(),
    status: 204,
    errors: ['not_found', 'conflict'],
    handler: async ({ principal, requestId, params }) => {
      const result = await deletePath(db(), actorOf(principal, requestId), params.pathId);
      if (result === 'not_found') {
        throw noSuchPath();
      }
      if (result === 'in_use') {
        throw new ApiError(
          'conflict',
          'This learning path is given to people. Take its assignments away first.',
        );
      }
      return null;
    },
  });
}

const REFUSED: Record<Exclude<PathCoursesResult['status'], 'set'>, () => ApiError> = {
  not_found: noSuchPath,
  course_not_found: () => new ApiError('not_found', 'One of the courses does not exist'),
  assigned: () =>
    new ApiError(
      'forbidden',
      'This learning path is given to people. Changing its courses needs the right to enrol them.',
    ),
};

export function registerLearningPathRoutes(api: Api, db: () => Database): void {
  registerCreateAndList(api, db);
  registerOne(api, db);
  registerDelete(api, db);

  /**
   * Sets which courses the path has, in order. Everyone on the path is enrolled in a course that
   * comes in and loses one that leaves, so a path in use also needs `enrolments.manage`.
   */
  api.route({
    method: 'put',
    path: `${ONE}/courses`,
    access: ACCESS,
    params: PathParams,
    body: SetPathCoursesBody,
    response: LearningPath,
    errors: ['not_found', 'conflict'],
    handler: async ({ principal, requestId, params, body, log }) => {
      const result = await setPathCourses(db(), actorOf(principal, requestId), {
        ...params,
        ...body,
        mayEnrol: principal.permissions.includes('enrolments.manage'),
      });
      if (result.status !== 'set') {
        throw REFUSED[result.status]();
      }
      log({ level: 'info', msg: 'learning path courses changed', pathId: params.pathId });
      return toPath(result.path);
    },
  });
}
