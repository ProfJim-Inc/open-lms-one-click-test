// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aCourse } from '../../../../../../test/courses';
import {
  fetchCourses,
  fetchReportCourses,
  loadCourseCategories,
} from '../../../../../_api/courses';
import type { ListState } from '../list-state';
import { loadHomeCourses, loadHomeResults, loadList } from '../load';

vi.mock('../../../../../_api/courses', () => ({
  fetchCourses: vi.fn(),
  fetchReportCourses: vi.fn(),
  loadCourseCategories: vi.fn(),
}));
vi.mock('../../../../../_api/people', () => ({ fetchPeople: vi.fn() }));

type Answer = Awaited<ReturnType<typeof fetchCourses>>;
const FIRST: ListState = {
  q: null,
  status: null,
  type: null,
  category: null,
  after: null,
  look: 'cards',
};
const LATER: ListState = { ...FIRST, q: 'price', after: 'abc' };
const page = (nextCursor: string | null = null): Answer => ({
  ok: true,
  data: { items: [aCourse()], nextCursor },
});
const answers = (...list: Answer[]): void => {
  list.forEach((answer) => vi.mocked(fetchCourses).mockResolvedValueOnce(answer));
};

beforeEach(() => {
  vi.mocked(fetchCourses).mockReset();
  vi.mocked(fetchReportCourses).mockReset();
  vi.mocked(loadCourseCategories).mockReset().mockResolvedValue([]);
});

describe('one page of courses', () => {
  it('asks the API for exactly the state in the address', async () => {
    answers(page());
    await loadList(LATER, false);
    expect(fetchCourses).toHaveBeenCalledWith('search=price&cursor=abc&limit=24');
  });

  it('hands on each course as a card, with the next page', async () => {
    answers(page('next-1'));
    expect(await loadList(FIRST, false)).toMatchObject({
      kind: 'courses',
      courses: [{ id: aCourse().id, title: 'Handling price objections', kind: 'link' }],
      next: 'next-1',
      recovered: false,
    });
  });

  it('starts again from the first page when only the page link went stale', async () => {
    answers({ ok: false, kind: 'invalid', paths: ['query.cursor'] }, page());
    expect(await loadList(LATER, false)).toMatchObject({
      kind: 'courses',
      state: { ...LATER, after: null },
      recovered: true,
    });
  });

  it('says a refused search is a problem with the search', async () => {
    answers({ ok: false, kind: 'invalid', paths: ['query.search'] });
    expect(await loadList(LATER, false)).toMatchObject({
      kind: 'problem',
      problem: { kind: 'search' },
    });
  });

  it('says when the API could not be reached, or refused the person', async () => {
    answers(
      { ok: false, kind: 'unavailable', reason: 'network' },
      { ok: false, kind: 'forbidden' },
    );
    expect(await loadList(FIRST, false)).toMatchObject({ problem: { kind: 'unavailable' } });
    expect(await loadList(FIRST, false)).toMatchObject({ problem: { kind: 'forbidden' } });
  });
});

describe('the courses by category', () => {
  const sales = { category: 'Sales', count: 9, courses: [aCourse()] };
  const others = { category: null, count: 1, courses: [aCourse()] };
  const section = { category: 'Sales', count: 9, courses: [{ kind: 'link' }] };

  it('stand in for the pages until something is searched, filtered or paged', async () => {
    vi.mocked(loadCourseCategories).mockResolvedValue([sales, others]);
    answers(page(), page(), page(), page());
    expect(await loadList(FIRST, false)).toMatchObject({
      categories: ['Sales'],
      sections: [section, { category: null }],
    });
    for (const state of [LATER, { ...FIRST, after: 'c' }, { ...FIRST, look: 'list' as const }]) {
      expect(await loadList(state, false)).toMatchObject({ categories: ['Sales'], sections: null });
    }
  });

  it('are left out when no course has one, or they could not be read', async () => {
    answers(page(), page());
    vi.mocked(loadCourseCategories).mockResolvedValueOnce([others]).mockResolvedValueOnce(null);
    expect(await loadList(FIRST, false)).toMatchObject({ kind: 'courses', sections: null });
    expect(await loadList(FIRST, false)).toMatchObject({ kind: 'courses', sections: null });
  });
});

describe('how many wait for a draft', () => {
  const DRAFT = '22222222-2222-4222-8222-222222222209';
  const items = [aCourse(), aCourse({ id: DRAFT, title: 'Renewal call', published: false })];
  const numbers = { learners: 2, completed: 0 };
  const waiting = { id: DRAFT, title: 'Renewal call', published: false, ...numbers };

  beforeEach(() => {
    answers({ ok: true, data: { items, nextCursor: null } });
    vi.mocked(fetchReportCourses).mockResolvedValue({
      ok: true,
      data: { items: [waiting], nextCursor: null },
    });
  });

  it('is read for the drafts on the page, among the same courses', async () => {
    const view = await loadList(LATER, true);
    expect(view).toMatchObject({ courses: [{ counts: null }, { id: DRAFT, counts: numbers }] });
    const [query] = vi.mocked(fetchReportCourses).mock.calls[0] ?? [];
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
      search: 'price',
      cursor: 'abc',
      published: 'false',
      limit: '100',
    });
  });

  it('is read for the drafts under each category', async () => {
    vi.mocked(loadCourseCategories).mockResolvedValue([
      { category: 'Sales', count: 2, courses: items },
    ]);
    expect(await loadList(FIRST, true)).toMatchObject({
      sections: [{ category: 'Sales', count: 2, courses: [{ counts: null }, { counts: numbers }] }],
    });
  });

  it('is not asked for someone who may not read it, or with no draft to show', async () => {
    await loadList(FIRST, false);
    answers(page());
    await loadList(FIRST, true);
    expect(fetchReportCourses).not.toHaveBeenCalled();
  });
});

describe('the courses on Home', () => {
  const { id, title } = aCourse();
  const counted = { id, title, published: true, learners: 3, completed: 1 };

  it('have their numbers, for a person who may read progress', async () => {
    answers(page());
    vi.mocked(fetchReportCourses).mockResolvedValue({
      ok: true,
      data: { items: [counted], nextCursor: null },
    });
    expect(await loadHomeCourses(true)).toMatchObject([
      { id, kind: 'link', counts: { learners: 3, completed: 1 } },
    ]);
    expect(vi.mocked(fetchCourses).mock.calls).toEqual(vi.mocked(fetchReportCourses).mock.calls);
  });

  it('are the results alone for a person who manages no courses', async () => {
    vi.mocked(fetchReportCourses).mockResolvedValue({
      ok: true,
      data: { items: [counted], nextCursor: null },
    });
    expect(await loadHomeResults()).toMatchObject([
      { id, title, kind: null, counts: { learners: 3, completed: 1 } },
    ]);
    expect(fetchCourses).not.toHaveBeenCalled();
    vi.mocked(fetchReportCourses).mockResolvedValue({ ok: false, kind: 'forbidden' });
    expect(await loadHomeResults()).toBeNull();
  });

  it('do without them for an author, and nobody asks for them', async () => {
    answers(page());
    expect(await loadHomeCourses(false)).toMatchObject([{ id, counts: null }]);
    expect(fetchReportCourses).not.toHaveBeenCalled();
  });

  it('still show when only the numbers could not be read', async () => {
    answers(page());
    vi.mocked(fetchReportCourses).mockResolvedValue({ ok: false, kind: 'forbidden' });
    expect(await loadHomeCourses(true)).toMatchObject([{ id, counts: null }]);
  });

  it('are null when the courses themselves could not be read', async () => {
    answers({ ok: false, kind: 'forbidden' });
    expect(await loadHomeCourses(false)).toBeNull();
  });
});
