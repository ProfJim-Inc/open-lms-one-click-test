import type { PageLoad } from './load-page';

/** What a search-only list shows: one search and one page of it. It lives in the address. */
export interface SearchState {
  q: string | null;
  /** The API's cursor for this page; null on the first page. */
  after: string | null;
}

/** A search helps with a list that has rows, or could have; not with lost access. */
export function searchable(view: PageLoad<SearchState, unknown>): boolean {
  if (view.kind === 'problem') {
    return view.problem.kind !== 'forbidden' && view.problem.kind !== 'session';
  }
  return view.rows.length > 0 || view.state.q !== null || view.state.after !== null;
}

export type AddressParams = Readonly<Record<string, string | string[] | undefined>>;

export interface Shape<T> {
  safeParse: (value: unknown) => { success: true; data: T | undefined } | { success: false };
}

export const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** The value, or null when the API would refuse it, so a mistyped address still shows a list. */
export function readParam<T>(shape: Shape<T>, raw: string | string[] | undefined): T | null {
  const parsed = shape.safeParse(first(raw));
  return parsed.success ? (parsed.data ?? null) : null;
}

/** The address asks for a search the API would refuse, so the list shows everything instead. */
export function refusedSearch(shape: Shape<string>, params: AddressParams): boolean {
  const raw = first(params.q)?.trim() ?? '';
  return raw !== '' && readParam(shape, params.q) === null;
}

export interface SearchShapes {
  q: Shape<string>;
  cursor: Shape<string>;
}

export const parseSearchState = (params: AddressParams, shapes: SearchShapes): SearchState => ({
  q: readParam(shapes.q, params.q),
  after: readParam(shapes.cursor, params.after),
});

const entries = (state: SearchState, cursorName: string): [string, string][] =>
  [
    ['q', state.q],
    [cursorName, state.after],
  ].filter((entry): entry is [string, string] => entry[1] !== null);

/** The address of the list at `path` in this state. */
export function searchHref(path: string, state: SearchState): string {
  const query = new URLSearchParams(entries(state, 'after')).toString();
  return query === '' ? path : `${path}?${query}`;
}

/** The query the API is asked with: the same state, one page. */
export const searchApiQuery = (state: SearchState, pageSize: number): string =>
  new URLSearchParams([...entries(state, 'cursor'), ['limit', String(pageSize)]]).toString();
