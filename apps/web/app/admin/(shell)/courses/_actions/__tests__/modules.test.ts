// @vitest-environment node
import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aCourse, COURSE_ID } from '../../../../../../test/courses';
import { theModules } from '../../../../../../test/modules';
import type { Course } from '../../../../../_api/course-shape';
import { saveModules } from '../../../../../_api/course-modules';
import { fetchCourses } from '../../../../../_api/courses';
import { notInLibrary } from '../../_copy/reasons';
import { findUnanswered, saveCourseModules } from '../modules';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/course-modules', () => ({
  fetchModules: vi.fn(),
  saveModules: vi.fn(),
}));
vi.mock('../../../../../_api/courses', () => ({ fetchCourses: vi.fn() }));

const NOW = '2026-11-02T10:20:00.000Z';
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: new Date(NOW) });
});
afterEach(() => vi.useRealTimers());

describe('saving the modules', () => {
  it('drops what the pages kept once they are saved', async () => {
    vi.mocked(saveModules).mockResolvedValue({ ok: true, data: theModules() });
    const result = await saveCourseModules(COURSE_ID, { revision: 4, modules: [] });
    expect(result.kind).toBe('modules');
    expect(vi.mocked(revalidatePath).mock.calls.flat()).toContain(`/admin/courses/${COURSE_ID}`);
  });

  it('sends nothing that is not a list of modules', async () => {
    expect(await saveCourseModules(COURSE_ID, { modules: 'all' })).toEqual({ kind: 'conflict' });
    expect(saveModules).not.toHaveBeenCalled();
  });

  it('names the item that the library no longer offers', async () => {
    const path = 'modules.0.items.1.libraryItemId';
    vi.mocked(saveModules).mockResolvedValue({ ok: false, kind: 'not_in_library', path });
    const items = ['Guide', 'Old talk'].map((title) => ({ title, libraryItemId: COURSE_ID }));
    const sent = { revision: 4, modules: [{ title: 'One', items }] };
    const result = await saveCourseModules(COURSE_ID, sent);
    expect(result).toEqual({ kind: 'not_in_library', title: 'Old talk' });
    expect(notInLibrary('Old talk')).toContain('“Old talk” is no longer in the library');
  });

  it('passes on that someone else was first, and drops nothing', async () => {
    vi.mocked(saveModules).mockResolvedValue({ ok: false, kind: 'modules_changed' });
    const result = await saveCourseModules(COURSE_ID, { revision: 4, modules: [] });
    expect(result).toEqual({ kind: 'modules_changed' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe('the course a lost answer was about', () => {
  const find = async (changes: Partial<Course>) => {
    const fresh = aCourse({ title: 'Price talk', published: false, content: null, ...changes });
    vi.mocked(fetchCourses).mockResolvedValue({
      ok: true,
      data: { items: [fresh], nextCursor: null },
    });
    return findUnanswered(' Price talk ', 25 * 60 * 1000);
  };

  it('is an untouched draft of that name, made since it was sent', async () => {
    expect(await find({})).toEqual({ kind: 'found', id: COURSE_ID });
    const query = new URLSearchParams(vi.mocked(fetchCourses).mock.calls[0]?.[0]);
    expect(query.get('search')).toBe('Price talk');
  });

  it.each<[string, Partial<Course>]>([
    ['of another name', { title: 'Price talk two' }],
    ['published', { published: true }],
    ['with something in it', { content: { kind: 'scorm' } }],
    ['made of modules', { moduleCounts: { modules: 1, items: 0 } }],
    ['changed since', { updatedAt: '2026-11-02T10:05:00.000Z' }],
    [
      'from before it was sent',
      { createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z' },
    ],
  ])('is not one %s', async (_what, changes) => {
    expect(await find(changes)).toEqual({ kind: 'found', id: null });
  });
});
