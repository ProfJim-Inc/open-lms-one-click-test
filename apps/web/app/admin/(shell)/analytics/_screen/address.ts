import { CourseListQuery, OVERVIEW_PERIODS } from '@open-lms/contracts';
import { z } from 'zod';
import {
  parseSearchState,
  readParam,
  refusedSearch,
  type AddressParams,
  type SearchState,
} from '../../../_list/search-state';

export const ANALYTICS_PATH = '/admin/analytics';
export const TEAMS_PATH = `${ANALYTICS_PATH}/teams`;
export const EXPORT_PATH = `${ANALYTICS_PATH}/export`;
export const PAGE_SIZE = 8;

export type PeriodDays = (typeof OVERVIEW_PERIODS)[number];
export const USUAL_PERIOD: PeriodDays = '30';

const Period = z.enum(OVERVIEW_PERIODS);
const TeamId = z.guid().toLowerCase();
const { search, cursor } = CourseListQuery.shape;

/** What everything on the page counts: the period, and one team or everyone the person may see. */
export interface Counted {
  days: PeriodDays;
  team: string | null;
}

/** What the page shows: what is counted, and one page of courses. It lives in the address. */
export interface AnalyticsState extends SearchState, Counted {}

/** The period a value names, or the usual one, so a mistyped address still shows the figures. */
export const periodOf = (raw: string | string[] | undefined): PeriodDays =>
  readParam(Period, raw) ?? USUAL_PERIOD;

export const countedOf = (params: AddressParams): Counted => ({
  days: periodOf(params.days),
  team: readParam(TeamId, params.team),
});

export const parseAnalyticsState = (params: AddressParams): AnalyticsState => ({
  ...parseSearchState(params, { q: search, cursor }),
  ...countedOf(params),
});

export const analyticsSearchRefused = (params: AddressParams): boolean =>
  refusedSearch(search, params);

const queryOf = (all: [string, string | null][]): string =>
  new URLSearchParams(
    all.filter((entry): entry is [string, string] => entry[1] !== null),
  ).toString();

export function analyticsHref({ days, team, q, after }: AnalyticsState): string {
  const query = queryOf([
    ['days', days === USUAL_PERIOD ? null : days],
    ['team', team],
    ['q', q],
    ['after', after],
  ]);
  return query === '' ? ANALYTICS_PATH : `${ANALYTICS_PATH}?${query}`;
}

/** The queries the API is asked with. It names a team by the id of its unit. */
export const summaryApiQuery = ({ days, team }: Counted): string =>
  queryOf([
    ['days', days],
    ['unit', team],
  ]);

export interface PageAsked {
  after: string | null;
  limit: number;
}

export const teamsApiQuery = (team: string | null, { after, limit }: PageAsked): string =>
  queryOf([
    ['parentId', team],
    ['cursor', after],
    ['limit', String(limit)],
  ]);

export const coursesApiQuery = (
  { q, team, after }: Omit<AnalyticsState, 'days'>,
  limit = PAGE_SIZE,
): string =>
  queryOf([
    ['search', q],
    ['unit', team],
    ['cursor', after],
    ['limit', String(limit)],
  ]);

/** The page with the same choices, saying that the file could not be made. */
export const exportFailedHref = ({ days, team }: Counted): string =>
  `${ANALYTICS_PATH}?${queryOf([
    ['days', days],
    ['team', team],
    ['export', 'failed'],
  ])}`;
