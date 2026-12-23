import { LibraryListQuery, type LibraryKind } from '@open-lms/contracts';
import {
  first,
  parseSearchState,
  readParam,
  refusedSearch,
  type AddressParams,
  type SearchState,
} from '../../../_list/search-state';

export const LIBRARY_PATH = '/admin/courses/library';
/** Where this tab keeps the trail of pages of the library. */
export const LIBRARY_TRAIL = 'lms_library_trail';
/** Two rows of three. The rest comes when it is asked for. */
export const FIRST_ITEMS = 6;
/** A multiple of the 2 and 3 column grids, so every full page fills its last row. */
export const PAGE_SIZE = 24;

/** Everything that decides what the library shows. It lives in the address. */
export interface LibraryState extends SearchState {
  type: LibraryKind | null;
  /** Every item, page by page, in place of the first few. */
  all: boolean;
}

const { search, cursor, kind } = LibraryListQuery.shape;

export const parseLibraryState = (params: AddressParams): LibraryState => {
  const { q, after } = parseSearchState(params, { q: search, cursor });
  // Only the full list has pages, so an address with a page is one of it.
  const all = first(params.show) === 'all' || after !== null;
  return { q, after, all, type: readParam(kind, params.type) };
};

export const librarySearchRefused = (params: AddressParams): boolean =>
  refusedSearch(search, params);

const query = (entries: readonly [string, string | null][]): string =>
  new URLSearchParams(
    entries.filter((entry): entry is [string, string] => entry[1] !== null),
  ).toString();

/** The address of the library in this state. */
export function libraryHref({ q, type, after, all }: LibraryState): string {
  const asked = query([
    ['q', q],
    ['type', type],
    ['show', all ? 'all' : null],
    ['after', after],
  ]);
  return asked === '' ? LIBRARY_PATH : `${LIBRARY_PATH}?${asked}`;
}

/** The query the API is asked with: the same state, one page. */
export const libraryApiQuery = ({ q, type, after, all }: LibraryState): string =>
  query([
    ['search', q],
    ['kind', type],
    ['cursor', after],
    ['limit', String(all ? PAGE_SIZE : FIRST_ITEMS)],
  ]);

/** A new search or type starts again with the first few. */
export const withFilters = (
  state: LibraryState,
  change: Partial<Pick<LibraryState, 'q' | 'type'>>,
): LibraryState => ({ ...state, ...change, after: null, all: false });

export const isFiltered = ({ q, type }: LibraryState): boolean => q !== null || type !== null;
