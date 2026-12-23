// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aCourse, COURSE_ID } from '../../../../../../test/courses';
import { fetchReportCourses } from '../../../../../_api/courses';
import { loadCountsOf, loadDraftCounts } from '../draft-counts';

vi.mock('../../../../../_api/courses', () => ({ fetchReportCourses: vi.fn() }));

const OTHER = '22222222-2222-4222-8222-222222222202';
const row = (id: string, learners: number) => ({
  id,
  title: 'Any',
  published: false,
  learners,
  completed: 1,
});
const page = (items: ReturnType<typeof row>[], nextCursor: string | null = null) =>
  ({ ok: true, data: { items, nextCursor } }) as const;
const asked = () =>
  vi
    .mocked(fetchReportCourses)
    .mock.calls.map(([query]) => Object.fromEntries(new URLSearchParams(query)));

beforeEach(() => vi.mocked(fetchReportCourses).mockReset());

describe('the numbers of drafts', () => {
  it('are looked for page by page, until each draft has its own', async () => {
    vi.mocked(fetchReportCourses)
      .mockResolvedValueOnce(page([row('unasked', 9), row(COURSE_ID, 2)], 'next-1'))
      .mockResolvedValueOnce(page([row(OTHER, 5)], 'next-2'));
    const counts = await loadDraftCounts([COURSE_ID, OTHER], 'category=Sales&limit=24');
    expect([...counts]).toEqual([
      [COURSE_ID, { learners: 2, completed: 1 }],
      [OTHER, { learners: 5, completed: 1 }],
    ]);
    const first = { category: 'Sales', published: 'false', limit: '100' };
    expect(asked()).toEqual([first, { ...first, cursor: 'next-1' }]);
  });

  it('are left out when they cannot be read, and the search for them ends', async () => {
    vi.mocked(fetchReportCourses).mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect((await loadDraftCounts([COURSE_ID], '')).size).toBe(0);
    vi.mocked(fetchReportCourses).mockReset().mockResolvedValue(page([], 'again'));
    expect((await loadDraftCounts([COURSE_ID], '')).size).toBe(0);
    expect(fetchReportCourses).toHaveBeenCalledTimes(10);
  });

  it('are not asked for without a draft', async () => {
    await loadDraftCounts([], '');
    expect(await loadCountsOf(aCourse())).toBeNull();
    expect(fetchReportCourses).not.toHaveBeenCalled();
  });

  it('are found for one course by its title, which may be too long to search for whole', async () => {
    vi.mocked(fetchReportCourses).mockResolvedValue(page([row(OTHER, 5), row(COURSE_ID, 2)]));
    const course = aCourse({ title: 'a'.repeat(120), published: false });
    expect(await loadCountsOf(course)).toEqual({ learners: 2, completed: 1 });
    expect(asked()).toEqual([{ search: 'a'.repeat(100), published: 'false', limit: '100' }]);
    expect(await loadCountsOf({ ...course, id: 'gone' })).toBeNull();
  });
});
