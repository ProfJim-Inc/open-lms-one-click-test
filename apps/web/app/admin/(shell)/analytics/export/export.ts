import 'server-only';
import type { ApiResult } from '../../../../_api/admin-call';
import { fetchReportCourses } from '../../../../_api/courses';
import type { Me } from '../../../../_api/me';
import { fetchLearningSummary, fetchUnitProgress } from '../../../../_api/progress';
import type { PageOf } from '../../../_list/load-page';
import {
  ANALYTICS_PATH,
  countedOf,
  coursesApiQuery,
  exportFailedHref,
  summaryApiQuery,
  teamsApiQuery,
  type Counted,
} from '../_screen/address';
import { toCsv } from './csv';
import { fileNameOf, rowsOf } from './rows';

const PAGE = 100;
/** 10,000 rows of a kind. Past it the export fails rather than leave some out unsaid. */
const MOST_PAGES = 100;

async function everyPage<T>(
  ask: (after: string | null) => Promise<ApiResult<PageOf<T>>>,
): Promise<T[] | null> {
  const all: T[] = [];
  let after: string | null = null;
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const answer: ApiResult<PageOf<T>> = await ask(after);
    if (!answer.ok) {
      return null;
    }
    all.push(...answer.data.items);
    after = answer.data.nextCursor;
    if (after === null) {
      return all;
    }
  }
  return null;
}

/** Back to the page as it was, which says the file could not be made. */
const sentBack = (counted: Counted): Response =>
  new Response(null, {
    status: 303,
    headers: { Location: exportFailedHref(counted) },
  });

/** The page itself then says why this person cannot open it. */
export const exportRefused = (): Response =>
  new Response(null, { status: 303, headers: { Location: ANALYTICS_PATH } });

/**
 * The page's numbers as a CSV file. Each read is one the page makes too, so the API decides whose
 * numbers are in it: a manager of some teams gets those teams and no courses.
 */
export async function exportLearning(params: URLSearchParams, me: Me): Promise<Response> {
  const counted = countedOf(Object.fromEntries(params));
  const { team } = counted;
  const [summary, teams, courses] = await Promise.all([
    fetchLearningSummary(summaryApiQuery(counted)),
    everyPage((after) => fetchUnitProgress(teamsApiQuery(team, { after, limit: PAGE }))),
    me.permissions.includes('progress.read')
      ? everyPage((after) => fetchReportCourses(coursesApiQuery({ q: null, team, after }, PAGE)))
      : [],
  ]);
  if (!summary.ok || teams === null || courses === null) {
    return sentBack(counted);
  }
  return new Response(toCsv(rowsOf({ summary: summary.data, teams, courses })), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileNameOf(summary.data)}"`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
