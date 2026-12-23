import { CourseKind, CourseListQuery } from '@open-lms/contracts';
import { z } from 'zod';

export const COURSES_PATH = '/admin/courses';
export const ADD_PATH = `${COURSES_PATH}/new`;
export const PROGRESS_PATH = '/admin/analytics';
/** A multiple of the 2, 3 and 4 column grids, so every full page fills its last row. */
export const PAGE_SIZE = 24;

const Status = z.enum(['published', 'draft']);
export type CourseStatusFilter = z.infer<typeof Status>;

const View = z.enum(['cards', 'list']);
export type CoursesLook = z.infer<typeof View>;

/** Everything that decides which courses the list shows. It lives in the address. */
export interface ListState {
  q: string | null;
  status: CourseStatusFilter | null;
  type: CourseKind | null;
  /** Empty for the courses that have none. */
  category: string | null;
  /** The API's cursor for this page; null on the first page. */
  after: string | null;
  /** Drawn as cards with pictures, or as rows. */
  look: CoursesLook;
}

export type AddressParams = Readonly<Record<string, string | string[] | undefined>>;

interface Shape<T> {
  safeParse: (value: unknown) => { success: true; data: T | undefined } | { success: false };
}

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

// Anything the API would refuse is dropped, so a mistyped address still shows a list.
function read<T>(shape: Shape<T>, raw: string | string[] | undefined): T | null {
  const parsed = shape.safeParse(first(raw));
  return parsed.success ? (parsed.data ?? null) : null;
}

const { search, cursor, category } = CourseListQuery.shape;

/** The address asks for a search the API would refuse, so the list shows every course instead. */
export function searchRefused(params: AddressParams): boolean {
  const raw = first(params.q)?.trim() ?? '';
  return raw !== '' && read(search, params.q) === null;
}

// The report has no pictures of its own to show, so it starts as rows.
const usualLook = (base: string): CoursesLook => (base === PROGRESS_PATH ? 'list' : 'cards');

export function parseListState(params: AddressParams, base: string = COURSES_PATH): ListState {
  return {
    q: read(search, params.q),
    status: read(Status, params.status),
    type: read(CourseKind, params.type),
    category: read(category, params.category),
    after: read(cursor, params.after),
    look: read(View, params.view) ?? usualLook(base),
  };
}

const keep = (all: [string, string | null][]): [string, string][] =>
  all.filter((entry): entry is [string, string] => entry[1] !== null);

/** The address of the list in this state. The progress report lists courses at its own `base`. */
export function listHref(state: ListState, base: string = COURSES_PATH): string {
  const query = new URLSearchParams(
    keep([
      ['q', state.q],
      ['status', state.status],
      ['type', state.type],
      ['category', state.category],
      ['after', state.after],
      ['view', state.look === usualLook(base) ? null : state.look],
    ]),
  ).toString();
  return query === '' ? base : `${base}?${query}`;
}

const publishedOf = (status: CourseStatusFilter | null): string | null =>
  status === null ? null : String(status === 'published');

/** The query the API is asked with: the same state, one page. */
export function toApiQuery(state: ListState): string {
  return new URLSearchParams(
    keep([
      ['search', state.q],
      ['published', publishedOf(state.status)],
      ['kind', state.type],
      ['category', state.category],
      ['cursor', state.after],
      ['limit', String(PAGE_SIZE)],
    ]),
  ).toString();
}

export type Filters = Pick<ListState, 'q' | 'status' | 'type' | 'category'>;

/** A new search or filter starts again at the first page. */
export function withFilters(state: ListState, change: Partial<Filters>): ListState {
  return { ...state, ...change, after: null };
}

/** The same list with nothing searched or filtered. */
export const clearedHref = (state: ListState, base: string): string =>
  listHref(withFilters(state, { q: null, status: null, type: null, category: null }), base);

export const hasFilters = (state: ListState): boolean =>
  [state.q, state.status, state.type, state.category].some((value) => value !== null);

/** The same for every page of one search. */
export const filterKey = (state: ListState, base: string): string =>
  listHref({ ...state, after: null }, base);
