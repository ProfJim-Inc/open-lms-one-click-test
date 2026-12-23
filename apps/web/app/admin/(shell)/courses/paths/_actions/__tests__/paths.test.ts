// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GROUP_ID } from '../../../../../../../test/groups';
import {
  aPath,
  ASSIGNMENT_ID,
  PATH_ID,
  pathCourses,
} from '../../../../../../../test/learning-paths';
import type { ApiResult } from '../../../../../../_api/admin-call';
import {
  changeDue,
  createAssignment,
  createPath,
  deletePath,
  fetchPath,
  setPathCourses,
  updatePath,
} from '../../../../../../_api/learning-paths';
import { assignPath, changeDueDate, changeOrder, removePath, savePath } from '../paths';

vi.mock('../../../../../../_api/learning-paths', () => ({
  changeDue: vi.fn(),
  createAssignment: vi.fn(),
  createPath: vi.fn(),
  deleteAssignment: vi.fn(),
  deletePath: vi.fn(),
  fetchPath: vi.fn(),
  setPathCourses: vi.fn(),
  updatePath: vi.fn(),
}));
vi.mock('../../../../../../_api/courses', () => ({ fetchCourses: vi.fn() }));

const [one, two, three] = pathCourses(1, 2, 3).map(({ id }) => id) as [string, string, string];
const GROUP = { kind: 'group', groupId: GROUP_ID } as const;
const NONE = { kind: 'none' } as const;
const PAST: ApiResult<never> = { ok: false, kind: 'invalid', paths: ['body.due.at'] };
const refused = (kind: 'not_found' | 'forbidden' | 'conflict') => ({ ok: false, kind }) as const;

beforeEach(() => vi.clearAllMocks());

describe('changing the courses of a path', () => {
  const up = { kind: 'move', courseId: three, before: two };

  it('starts from what is saved now, so what someone else added stays', async () => {
    vi.mocked(fetchPath).mockResolvedValue({ ok: true, data: aPath(pathCourses(1, 2, 3, 4)) });
    vi.mocked(setPathCourses).mockResolvedValue({ ok: true, data: aPath() });
    expect(await changeOrder(PATH_ID, up)).toMatchObject({ kind: 'saved' });
    const [four] = pathCourses(4);
    expect(setPathCourses).toHaveBeenCalledWith(PATH_ID, [one, three, two, four?.id]);
  });

  it.each([
    ['a course that is gone', 'not_found', 'course_gone'],
    ['a path given to people this person may not enroll', 'forbidden', 'given'],
    ['another change at that moment', 'conflict', 'conflict'],
  ] as const)('tells %s apart', async (_what, answer, kind) => {
    vi.mocked(fetchPath).mockResolvedValue({ ok: true, data: aPath() });
    vi.mocked(setPathCourses).mockResolvedValue(refused(answer));
    expect(await changeOrder(PATH_ID, up)).toEqual({ kind });
  });

  it('says when the path itself is gone, and sends nothing', async () => {
    vi.mocked(fetchPath).mockResolvedValue(refused('not_found'));
    expect(await changeOrder(PATH_ID, up)).toEqual({ kind: 'gone' });
    expect(setPathCourses).not.toHaveBeenCalled();
  });

  it.each([
    ['a path id that is not one', 'sales', up],
    ['a change that is not one', PATH_ID, { kind: 'move', courseId: 'x', before: null }],
  ])('asks nothing for %s', async (_what, id, change) => {
    expect(await changeOrder(id, change)).toMatchObject({ kind: 'failed' });
    expect(fetchPath).not.toHaveBeenCalled();
  });
});

describe('saving a path', () => {
  it('makes a new one, or changes the one it is given', async () => {
    vi.mocked(createPath).mockResolvedValue({ ok: true, data: aPath() });
    vi.mocked(updatePath).mockResolvedValue({ ok: true, data: aPath() });
    const values = { title: 'First week', description: '' };
    expect(await savePath(null, values)).toEqual({ kind: 'saved', id: PATH_ID });
    expect(await savePath(PATH_ID, values)).toEqual({ kind: 'saved', id: PATH_ID });
    expect(createPath).toHaveBeenCalledTimes(1);
    expect(updatePath).toHaveBeenCalledWith(PATH_ID, values);
  });

  it('names the field that is wrong, found here or by the API', async () => {
    expect(await savePath(null, { title: ' ', description: '' })).toEqual({
      kind: 'invalid',
      fields: ['title'],
    });
    expect(createPath).not.toHaveBeenCalled();
    vi.mocked(createPath).mockResolvedValue({ ok: false, kind: 'invalid', paths: ['body.title'] });
    expect(await savePath(null, { title: 'x', description: '' })).toEqual({
      kind: 'invalid',
      fields: ['title'],
    });
  });

  it('says a path people have is not deleted', async () => {
    vi.mocked(deletePath).mockResolvedValue(refused('conflict'));
    expect(await removePath(PATH_ID)).toEqual({ kind: 'conflict' });
  });
});

describe('giving a path to people', () => {
  it.each([true, false])('says whether it is new: %s', async (created) => {
    vi.mocked(createAssignment).mockResolvedValue({
      ok: true,
      data: {
        id: ASSIGNMENT_ID,
        pathId: PATH_ID,
        target: { ...GROUP, name: 'Book club' },
        due: NONE,
        createdAt: '2026-11-16T09:00:00.000Z',
        created,
      },
    });
    expect(await assignPath(PATH_ID, { target: GROUP, due: NONE })).toEqual({
      kind: 'assigned',
      created,
    });
  });

  it('tells a date that has passed and a target that is gone apart', async () => {
    vi.mocked(createAssignment).mockResolvedValueOnce(PAST);
    expect(await assignPath(PATH_ID, { target: GROUP, due: NONE })).toEqual({ kind: 'past' });
    vi.mocked(createAssignment).mockResolvedValueOnce(refused('not_found'));
    expect(await assignPath(PATH_ID, { target: GROUP, due: NONE })).toEqual({
      kind: 'target_gone',
    });
    vi.mocked(changeDue).mockResolvedValueOnce(PAST);
    expect(await changeDueDate(PATH_ID, ASSIGNMENT_ID, NONE)).toEqual({ kind: 'past' });
  });

  it('sends nothing without someone to give it to', async () => {
    expect(await assignPath(PATH_ID, { target: undefined, due: NONE })).toMatchObject({
      kind: 'failed',
    });
    expect(createAssignment).not.toHaveBeenCalled();
  });
});
