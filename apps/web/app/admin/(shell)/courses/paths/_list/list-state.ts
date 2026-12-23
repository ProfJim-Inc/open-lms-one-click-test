import {
  COURSES_PATH,
  parseListState,
  PROGRESS_PATH,
  type AddressParams,
  type ListState,
} from '../../_list/list-state';

export const PATHS_PATH = `${COURSES_PATH}/paths`;
/** Where someone who reads progress but does not manage courses finds the paths. */
export const PATH_REPORTS_PATH = `${PROGRESS_PATH}/paths`;
export const pathHref = (id: string): string => `${PATHS_PATH}/${encodeURIComponent(id)}`;

export const pathReportHref = (id: string): string =>
  `${PATH_REPORTS_PATH}/${encodeURIComponent(id)}`;

/** The list of courses' own state, of which paths have only a search and a page. */
export const parsePathsState = ({ q, after }: AddressParams): ListState =>
  parseListState({ q, after }, PATHS_PATH);

/** The report's list has no search: the API gives it none. */
export const parseReportsState = ({ after }: AddressParams): ListState =>
  parseListState({ after }, PATH_REPORTS_PATH);
