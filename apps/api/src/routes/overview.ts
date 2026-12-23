import { Overview, OverviewQuery } from '@open-lms/contracts';
import { type Database, type OverviewFigures } from '@open-lms/db';
import { anyOf, overUnits, type Api } from '../http/route.js';
import { overviewFor } from '../overview/answer.js';
import { shortCache, type ShortCache } from '../overview/cache.js';

/** How long one read of the figures is given again. The answer's `asOf` says how old it is. */
export const OVERVIEW_KEEP_MS = 60_000;
const OVERVIEW_MAX_ANSWERS = 1_000;

export function registerOverviewRoutes(
  api: Api,
  db: () => Database,
  cache: ShortCache<OverviewFigures> = shortCache({
    keepMs: OVERVIEW_KEEP_MS,
    maxEntries: OVERVIEW_MAX_ANSWERS,
  }),
): void {
  api.route({
    method: 'get',
    path: '/admin/overview',
    // Each permission opens a part of the page; a caller with none of them has no overview.
    access: anyOf(overUnits('people.read'), overUnits('progress.read'), 'courses.manage'),
    query: OverviewQuery,
    response: Overview,
    handler: ({ principal, scopes, query }) =>
      overviewFor(db(), cache, { principal, scopes }, query.days),
  });
}
