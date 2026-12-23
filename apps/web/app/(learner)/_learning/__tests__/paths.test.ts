// @vitest-environment node
import type { MyPath } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readMyCourse } from '../../../_api/learning';
import { listMyPaths, readMyPath } from '../../../_api/my-paths';
import { usesSample } from '../../_home/uses-sample';
import { myCourse } from '../../../../test/learning';
import { aLearnerPath } from '../../../../test/learner-paths';
import { loadNextCourse, loadPaths } from '../paths';

vi.mock('../../../_api/my-paths', () => ({ listMyPaths: vi.fn(), readMyPath: vi.fn() }));
vi.mock('../../../_api/learning', () => ({ readMyCourse: vi.fn() }));
vi.mock('../../_home/uses-sample', () => ({ usesSample: vi.fn() }));

const NEXT = { id: 'next', title: 'Fire safety' };
const FAILURE = { ok: false, failure: { code: 'internal', status: 500, requestId: null } } as const;
const path = (id: string, changes: Partial<MyPath> = {}): MyPath => ({
  id,
  title: id,
  description: null,
  assignedAt: '2026-11-16T09:00:00.000Z',
  dueAt: null,
  overdue: false,
  completedCourses: 1,
  totalCourses: 3,
  completedAt: null,
  nextCourse: NEXT,
  ...changes,
});
const paths = (...items: MyPath[]) =>
  vi.mocked(listMyPaths).mockResolvedValue({ ok: true, data: { items, nextCursor: null } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(usesSample).mockReturnValue(false);
  vi.mocked(readMyPath).mockResolvedValue(FAILURE);
});

describe('the paths of a learner', () => {
  it('come with their courses in order', async () => {
    const courses = [{ ...NEXT, completedAt: null }];
    paths(path('one'));
    vi.mocked(readMyPath).mockResolvedValue({ ok: true, data: { ...path('one'), courses } });
    expect(await loadPaths()).toMatchObject([{ id: 'one', courses }]);
  });

  it('show the next course when a path cannot be read whole', async () => {
    paths(path('one'), path('done', { nextCourse: null }));
    expect(await loadPaths()).toMatchObject([
      { id: 'one', courses: [{ ...NEXT, completedAt: null }] },
      { id: 'done', courses: [] },
    ]);
  });

  it('ask for the courses of a limited number of paths', async () => {
    paths(...Array.from({ length: 40 }, (_unused, n) => path(String(n))));
    expect(await loadPaths()).toHaveLength(40);
    expect(readMyPath).toHaveBeenCalledTimes(25);
  });

  it('ask for the courses of those still to do before the finished ones', async () => {
    const finished = Array.from({ length: 30 }, (_unused, n) =>
      path(`done ${n}`, { completedAt: '2026-11-16T09:00:00.000Z', nextCourse: null }),
    );
    paths(...finished, path('to do'));
    await loadPaths();
    expect(readMyPath).toHaveBeenCalledTimes(25);
    expect(readMyPath).toHaveBeenCalledWith('to do');
  });

  it('are told apart from none when they cannot be read', async () => {
    vi.mocked(listMyPaths).mockResolvedValue(FAILURE);
    expect(await loadPaths()).toBeNull();
  });

  it('are not asked for while the page shows samples', async () => {
    vi.mocked(usesSample).mockReturnValue(true);
    expect(await loadPaths()).toEqual([]);
    expect(listMyPaths).not.toHaveBeenCalled();
  });
});

describe('the course to take next', () => {
  const listed = myCourse();
  const list = { items: [listed], nextCursor: 'more' };
  const missing = aLearnerPath('Everything', [NEXT, listed.course]);

  it('is read when the first page of the courses does not hold it', async () => {
    const next = myCourse({ enrolmentId: 'next row' });
    vi.mocked(readMyCourse).mockResolvedValue({ ok: true, data: next });
    const done = aLearnerPath('Done', [{ id: 'old', title: 'Old' }], { done: 1 });
    expect(await loadNextCourse(list, [done, missing])).toBe(next);
    expect(readMyCourse).toHaveBeenCalledWith(NEXT.id);
  });

  it('is nothing when it could not be read', async () => {
    vi.mocked(readMyCourse).mockResolvedValue(FAILURE);
    expect(await loadNextCourse(list, [missing])).toBeNull();
  });

  it('is not asked for when it is listed already, or there is no path', async () => {
    expect(await loadNextCourse(list, [aLearnerPath('Here', [listed.course])])).toBeNull();
    expect(await loadNextCourse(list, [])).toBeNull();
    expect(await loadNextCourse(list, null)).toBeNull();
    expect(readMyCourse).not.toHaveBeenCalled();
  });
});
