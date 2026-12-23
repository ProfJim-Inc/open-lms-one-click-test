import {
  PathLearners,
  PathLearnersQuery,
  PathParams,
  PathReport,
  ReportedPaths,
  ReportedPathsQuery,
} from '@open-lms/contracts';
import { listPathLearners, listReportedPaths, pathCounts, type Database } from '@open-lms/db';
import { decodeCursor, encodeCursor } from '../cursor.js';
import { overUnits, type Api } from '../http/route.js';
import { CourseListKey } from './course-shapes.js';
import { DueListKey, noSuchPath, toStanding } from './path-shapes.js';

// A manager of units gets the same answers about the people of those units only.
const ACCESS = overUnits('progress.read');
const PATHS = '/progress/learning-paths';

function registerCounts(api: Api, db: () => Database): void {
  /** The paths to report on. A manager of units sees those one of their people is on. */
  api.route({
    method: 'get',
    path: PATHS,
    access: ACCESS,
    query: ReportedPathsQuery,
    response: ReportedPaths,
    handler: async ({ scope, query }) => {
      const after = decodeCursor(CourseListKey, query.cursor);
      const page = await listReportedPaths(db(), scope, { after, limit: query.limit });
      return { items: page.items, nextCursor: encodeCursor(page.next) };
    },
  });

  /** How many people are on the path, how many completed it, and how many are late now. */
  api.route({
    method: 'get',
    path: `${PATHS}/:pathId`,
    access: ACCESS,
    params: PathParams,
    response: PathReport,
    errors: ['not_found'],
    handler: async ({ scope, params }) => {
      const counts = await pathCounts(db(), scope, params.pathId);
      if (!counts) {
        throw noSuchPath();
      }
      return counts;
    },
  });
}

export function registerPathReportRoutes(api: Api, db: () => Database): void {
  registerCounts(api, db);

  /** The people on the path, or only those who are late, the longest overdue first. */
  api.route({
    method: 'get',
    path: `${PATHS}/:pathId/learners`,
    access: ACCESS,
    params: PathParams,
    query: PathLearnersQuery,
    response: PathLearners,
    errors: ['not_found'],
    handler: async ({ scope, params, query }) => {
      const page = await listPathLearners(db(), scope, {
        ...params,
        status: query.status,
        after: decodeCursor(DueListKey, query.cursor),
        limit: query.limit,
      });
      if (!page) {
        throw noSuchPath();
      }
      const items = page.items.map((row) => ({
        ...toStanding(row),
        userId: row.userId,
        displayName: row.displayName,
        email: row.email,
      }));
      return { items, nextCursor: encodeCursor(page.next) };
    },
  });
}
