import { MyPathDetail, MyPaths, MyPathsQuery, PathParams } from '@open-lms/contracts';
import { findMyPath, listMyPaths, type Database } from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { decodeCursor, encodeCursor } from '../cursor.js';
import { type Api } from '../http/route.js';
import { DueListKey, isoText, noSuchPath, toMyPath } from './path-shapes.js';

const me = ({ organisationId, id }: Principal) => ({ organisationId, userId: id });

/** Everything here is about the signed-in person: no person id is read from the request. */
export function registerMyPathRoutes(api: Api, db: () => Database): void {
  /** My paths with a published course, the one due soonest first. */
  api.route({
    method: 'get',
    path: '/me/learning-paths',
    access: 'signed-in',
    query: MyPathsQuery,
    response: MyPaths,
    handler: async ({ principal, query }) => {
      const page = await listMyPaths(db(), me(principal), {
        after: decodeCursor(DueListKey, query.cursor),
        limit: query.limit,
      });
      return { items: page.items.map(toMyPath), nextCursor: encodeCursor(page.next) };
    },
  });

  /**
   * One of my paths with its courses. One I am not on, or without a published course, answers as
   * one that does not exist.
   */
  api.route({
    method: 'get',
    path: '/me/learning-paths/:pathId',
    access: 'signed-in',
    params: PathParams,
    response: MyPathDetail,
    errors: ['not_found'],
    handler: async ({ principal, params }) => {
      const found = await findMyPath(db(), me(principal), params.pathId);
      if (!found) {
        throw noSuchPath();
      }
      const courses = found.courses.map((course) => ({
        ...course,
        completedAt: isoText(course.completedAt),
      }));
      return { ...toMyPath(found), courses };
    },
  });
}
