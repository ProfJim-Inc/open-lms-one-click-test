import 'server-only';
import type { PathSummary } from '@open-lms/contracts';
import { fetchPaths, fetchReportedPaths } from '../../../../../_api/learning-paths';
import { onlyTheCursor, problemOf, type ListProblem } from '../../../../_list/problem';
import { toApiQuery, type ListState } from '../../_list/list-state';

/** What a card shows. The report tells no more than the name. */
export type PathCard = Pick<PathSummary, 'id' | 'title'> &
  Partial<Pick<PathSummary, 'courseCount' | 'updatedAt'>>;

export type PathsView =
  | {
      kind: 'paths';
      state: ListState;
      paths: PathCard[];
      next: string | null;
      /** The address named a page the API no longer accepts, so this is the first page. */
      recovered: boolean;
    }
  | { kind: 'problem'; state: ListState; problem: ListProblem };

type Fetch = (
  query: string,
) => ReturnType<typeof fetchPaths> | ReturnType<typeof fetchReportedPaths>;

async function load(fetch: Fetch, state: ListState, recovered = false): Promise<PathsView> {
  const answer = await fetch(toApiQuery(state));
  if (answer.ok) {
    const { items: paths, nextCursor: next } = answer.data;
    return { kind: 'paths', state, paths, next, recovered };
  }
  return onlyTheCursor(answer, state.after)
    ? load(fetch, { ...state, after: null }, true)
    : { kind: 'problem', state, problem: problemOf(answer) };
}

/** One page of paths for the state in the address, or the reason there is none. */
export const loadPaths = (state: ListState): Promise<PathsView> =>
  load((query) => fetchPaths(query), state);

/** The same for someone who reads progress: the paths of the people they may see. */
export const loadReportedPaths = (state: ListState): Promise<PathsView> =>
  load((query) => fetchReportedPaths(query), state);
