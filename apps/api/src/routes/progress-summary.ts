import {
  LearningSummary,
  LearningSummaryQuery,
  UnitProgressList,
  UnitProgressQuery,
} from '@open-lms/contracts';
import { countUnitProgress, listUnits, type Database, type UnitScope } from '@open-lms/db';
import { decodeCursor, encodeCursor, UnitCursor } from '../http/cursor.js';
import { overUnits, type Api } from '../http/route.js';
import { shortCache } from '../overview/cache.js';
import { summaryFor, type SummaryCache } from '../overview/summary.js';
import { noUnit } from './org-tree-answers.js';
import { OVERVIEW_KEEP_MS } from './overview.js';

// Managers of some units only too; each read gets the units they hold.
const ACCESS = overUnits('progress.read');
const MAX_ANSWERS = 1_000;

async function unitsPage(db: Database, scope: UnitScope, query: UnitProgressQuery) {
  const page = await listUnits(db, scope, {
    parentId: query.parentId,
    search: query.q,
    after: decodeCursor(UnitCursor, query.cursor),
    limit: query.limit,
  });
  if (!page) {
    throw noUnit();
  }
  const ids = page.items.map(({ id }) => id);
  const countsOf = await countUnitProgress(db, scope, ids);
  return {
    items: page.items.map(({ id, name, path }) => ({ id, name, path, ...countsOf(id) })),
    nextCursor: page.next && encodeCursor(page.next),
  };
}

export function registerProgressSummaryRoutes(
  api: Api,
  db: () => Database,
  cache: SummaryCache = shortCache({ keepMs: OVERVIEW_KEEP_MS, maxEntries: MAX_ANSWERS }),
): void {
  /** Learning over a period: its figures, each day, and the period before. */
  api.route({
    method: 'get',
    path: '/progress/summary',
    access: ACCESS,
    query: LearningSummaryQuery,
    response: LearningSummary,
    handler: async ({ scope, query }) => {
      const summary = await summaryFor(db(), cache, scope, query);
      if (!summary) {
        throw noUnit();
      }
      return summary;
    },
  });

  /** Units with how far their people are: the top, those under one unit, or a search by name. */
  api.route({
    method: 'get',
    path: '/progress/units',
    access: ACCESS,
    query: UnitProgressQuery,
    response: UnitProgressList,
    handler: ({ scope, query }) => unitsPage(db(), scope, query),
  });
}
