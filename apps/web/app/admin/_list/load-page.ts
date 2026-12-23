import 'server-only';
import type { ApiResult } from '../../_api/admin-call';
import type { Paged } from './navigation';
import { onlyTheCursor, problemOf, type ListProblem } from './problem';

export interface PageOf<T> {
  items: T[];
  nextCursor: string | null;
}

export type PageLoad<S extends Paged, T> =
  | {
      kind: 'rows';
      state: S;
      rows: T[];
      next: string | null;
      /** The address named a page the API no longer accepts, so this is the first page. */
      recovered: boolean;
    }
  | { kind: 'problem'; state: S; problem: ListProblem };

/** One page for the state in the address, from the first page when its link went stale. */
export async function loadPage<S extends Paged, T>(
  state: S,
  ask: (state: S) => Promise<ApiResult<PageOf<T>>>,
  recovered = false,
): Promise<PageLoad<S, T>> {
  const answer = await ask(state);
  if (answer.ok) {
    const { items, nextCursor } = answer.data;
    return { kind: 'rows', state, rows: items, next: nextCursor, recovered };
  }
  return onlyTheCursor(answer, state.after)
    ? loadPage({ ...state, after: null }, ask, true)
    : { kind: 'problem', state, problem: problemOf(answer) };
}
