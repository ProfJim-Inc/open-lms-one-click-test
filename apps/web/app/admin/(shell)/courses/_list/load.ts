import 'server-only';
import type { ReportCourseList } from '@open-lms/contracts';
import type { ApiFailure, ApiResult } from '../../../../_api/admin-call';
import type { CoursePage } from '../../../../_api/course-shape';
import { fetchCourses, fetchReportCourses, loadCourseCategories } from '../../../../_api/courses';
import { problemOf, type ListProblem } from '../../../_list/problem';
import { loadDraftCounts } from '../_course/draft-counts';
import { toCard, toReportCard, type CourseCard, type LearnerCounts } from '../_course/model';
import { hasFilters, toApiQuery, type ListState } from './list-state';

export type { ListProblem };

export interface CourseSection {
  /** Null for the courses without a category. */
  category: string | null;
  count: number;
  courses: CourseCard[];
}

export type ListView =
  | {
      kind: 'courses';
      state: ListState;
      courses: CourseCard[];
      next: string | null;
      /** The address named a page the API no longer accepts, so this is the first page. */
      recovered: boolean;
      /** The categories in use, to choose from. Empty when there are none. */
      categories: string[];
      /** The courses by category, in place of the pages, while nothing is searched or filtered. */
      sections: CourseSection[] | null;
    }
  | { kind: 'problem'; state: ListState; problem: ListProblem };

const onlyTheCursor = (failure: ApiFailure, state: ListState): boolean =>
  failure.kind === 'invalid' &&
  state.after !== null &&
  failure.paths.length > 0 &&
  failure.paths.every((path) => path === 'query.cursor');

type Cards = (query: string) => Promise<ApiResult<{ cards: CourseCard[]; next: string | null }>>;

function cardsOf<Page extends CoursePage | ReportCourseList>(
  answer: ApiResult<Page>,
  toCards: (page: Page) => CourseCard[],
): Awaited<ReturnType<Cards>> {
  return answer.ok
    ? { ok: true, data: { cards: toCards(answer.data), next: answer.data.nextCursor } }
    : answer;
}

const library: Cards = async (query) =>
  cardsOf(await fetchCourses(query), (page) => page.items.map(toCard));
const reported: Cards = async (query) =>
  cardsOf(await fetchReportCourses(query), (page) => page.items.map(toReportCard));

async function load(cards: Cards, state: ListState, recovered: boolean): Promise<ListView> {
  const answer = await cards(toApiQuery(state));
  if (answer.ok) {
    const { cards: courses, next } = answer.data;
    return { kind: 'courses', state, courses, next, recovered, categories: [], sections: null };
  }
  // A page link can go stale (a course was renamed). The first page never does.
  return onlyTheCursor(answer, state)
    ? load(cards, { ...state, after: null }, true)
    : { kind: 'problem', state, problem: problemOf(answer) };
}

async function loadLibrary(state: ListState): Promise<ListView> {
  const [view, found] = await Promise.all([load(library, state, false), loadCourseCategories()]);
  if (view.kind === 'problem' || found === null) {
    return view;
  }
  const categories = found.flatMap(({ category }) => category ?? []);
  const plain = !hasFilters(state) && state.after === null && state.look === 'cards';
  const sections = found.map((section) => ({ ...section, courses: section.courses.map(toCard) }));
  return { ...view, categories, sections: plain && categories.length > 0 ? sections : null };
}

/** Adds to each draft on the page how many learners it has. */
async function withCounts(view: ListView): Promise<ListView> {
  if (view.kind === 'problem') {
    return view;
  }
  const { state, courses, sections } = view;
  const shown = sections ? sections.flatMap((section) => section.courses) : courses;
  const drafts = shown.filter((course) => course.state !== 'published').map(({ id }) => id);
  const counts = await loadDraftCounts(drafts, toApiQuery(state));
  const counted = (cards: CourseCard[]) =>
    cards.map((card) => ({ ...card, counts: counts.get(card.id) ?? null }));
  return {
    ...view,
    courses: counted(courses),
    sections: sections?.map((one) => ({ ...one, courses: counted(one.courses) })) ?? null,
  };
}

/** One page of courses for the state in the address, or the reason there is none. */
export async function loadList(state: ListState, readsProgress: boolean): Promise<ListView> {
  const view = await loadLibrary(state);
  return readsProgress ? withCounts(view) : view;
}

const HOME_COURSES = 4;

/** A course on Home, with its numbers when this person may read them and they came. */
export interface HomeCourse extends CourseCard {
  counts: LearnerCounts | null;
}

/**
 * The first few courses by title, for Home. Null when they could not be read. Both lists have the
 * same order, so the same page of each holds the same courses.
 */
export async function loadHomeCourses(readsProgress: boolean): Promise<HomeCourse[] | null> {
  const query = `limit=${HOME_COURSES}`;
  const [answer, report] = await Promise.all([
    library(query),
    readsProgress ? fetchReportCourses(query) : null,
  ]);
  if (!answer.ok) {
    return null;
  }
  const counted = new Map(report?.ok ? report.data.items.map((item) => [item.id, item]) : []);
  return answer.data.cards.map((card) => {
    const item = counted.get(card.id);
    return {
      ...card,
      counts: item ? { learners: item.learners, completed: item.completed } : null,
    };
  });
}

/** The same few with their numbers, for a person who reads progress but manages no courses. */
export async function loadHomeResults(): Promise<HomeCourse[] | null> {
  const report = await fetchReportCourses(`limit=${HOME_COURSES}`);
  return report.ok
    ? report.data.items.map((item) => ({
        ...toReportCard(item),
        counts: { learners: item.learners, completed: item.completed },
      }))
    : null;
}

/** The same page for someone who reads progress but does not manage courses. */
export const loadReportList = (state: ListState): Promise<ListView> => load(reported, state, false);
