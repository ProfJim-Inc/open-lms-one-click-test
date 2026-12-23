import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COURSE_ID } from '../../../../../../test/courses';
import { fetchReportCourses } from '../../../../../_api/courses';
import { loadReportTitle } from '../load';

vi.mock('../../../../../_api/courses', () => ({ fetchReportCourses: vi.fn() }));
const listed = (id: string, title: string) =>
  vi.mocked(fetchReportCourses).mockResolvedValue({
    ok: true,
    data: {
      items: [{ id, title, published: true, learners: 3, completed: 1 }],
      nextCursor: null,
    },
  });

beforeEach(() => vi.mocked(fetchReportCourses).mockReset());

describe('the title of a report', () => {
  it('is the one the API lists for this course, not the words in the address', async () => {
    listed(COURSE_ID, 'Handling price objections');
    expect(await loadReportTitle(COURSE_ID, 'handling')).toBe('Handling price objections');
    expect(fetchReportCourses).toHaveBeenCalledWith('search=handling&limit=100');
  });

  it('is unknown when the address names another course, or none', async () => {
    listed('22222222-2222-4222-8222-222222222209', 'Something else');
    expect(await loadReportTitle(COURSE_ID, 'Something')).toBeNull();
    expect(await loadReportTitle(COURSE_ID, undefined)).toBeNull();
  });

  it('is unknown when the list fails, so the report still shows', async () => {
    vi.mocked(fetchReportCourses).mockResolvedValue({ ok: false, kind: 'unavailable' } as never);
    expect(await loadReportTitle(COURSE_ID, 'price')).toBeNull();
  });
});
