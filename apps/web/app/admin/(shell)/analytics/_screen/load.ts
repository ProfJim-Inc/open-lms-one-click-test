import 'server-only';
import type { LearningSummary, ReportCourse, UnitProgress } from '@open-lms/contracts';
import type { ApiResult } from '../../../../_api/admin-call';
import { fetchReportCourses } from '../../../../_api/courses';
import { fetchLearningSummary, fetchUnitProgress } from '../../../../_api/progress';
import { loadPage, type PageLoad } from '../../../_list/load-page';
import { problemOf, type ListProblem } from '../../../_list/problem';
import {
  coursesApiQuery,
  PAGE_SIZE,
  summaryApiQuery,
  teamsApiQuery,
  type AnalyticsState,
} from './address';

export interface TeamPick {
  id: string;
  name: string;
}

type Problem = { kind: 'problem'; problem: ListProblem };

export type FiguresView = { kind: 'figures'; summary: LearningSummary } | Problem;
export type TeamsView = { kind: 'rows'; rows: UnitProgress[]; more: boolean } | Problem;
export type CoursesView = PageLoad<AnalyticsState, ReportCourse>;

export interface AnalyticsView {
  state: AnalyticsState;
  figures: FiguresView;
  /** The teams at the top of what this person sees, or those under the one chosen. */
  teams: TeamsView;
  /** Null for a manager of some teams: the API lists courses only across the organisation. */
  courses: CoursesView | null;
  /** The address named a team this person cannot see, or that is gone, so everyone is shown. */
  teamGone: boolean;
}

const problem = (answer: Extract<ApiResult<unknown>, { ok: false }>): Problem => ({
  kind: 'problem',
  problem: problemOf(answer),
});

async function loadTeams(team: string | null): Promise<TeamsView> {
  const answer = await fetchUnitProgress(teamsApiQuery(team, { after: null, limit: PAGE_SIZE }));
  return answer.ok
    ? { kind: 'rows', rows: answer.data.items, more: answer.data.nextCursor !== null }
    : problem(answer);
}

const loadCourses = (state: AnalyticsState): Promise<CoursesView> =>
  loadPage(state, (asked) => fetchReportCourses(coursesApiQuery(asked)));

/** Everything the page counts, and the courses for someone who may read them. */
export async function loadAnalytics(
  state: AnalyticsState,
  readsEveryCourse: boolean,
): Promise<AnalyticsView> {
  const [answer, teams, courses] = await Promise.all([
    fetchLearningSummary(summaryApiQuery(state)),
    loadTeams(state.team),
    readsEveryCourse ? loadCourses(state) : null,
  ]);
  if (!answer.ok && answer.kind === 'not_found' && state.team !== null) {
    const everyone = await loadAnalytics({ ...state, team: null, after: null }, readsEveryCourse);
    return { ...everyone, teamGone: true };
  }
  const figures: FiguresView = answer.ok
    ? { kind: 'figures', summary: answer.data }
    : problem(answer);
  return { state: courses?.state ?? state, figures, teams, courses, teamGone: false };
}
