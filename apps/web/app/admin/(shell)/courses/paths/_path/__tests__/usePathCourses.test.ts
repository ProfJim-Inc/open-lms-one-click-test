import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pathCourses, PATH_ID } from '../../../../../../../test/learning-paths';
import { navigation, resetNavigation } from '../../../../../../../test/next-navigation';
import { changeOrderAction } from '../../_actions/actions';
import type { OrderResult } from '../../_actions/paths';
import { usePathCourses } from '../usePathCourses';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_actions/actions', () => ({ changeOrderAction: vi.fn() }));

const saved = pathCourses(1, 2, 3);
const [one, two, three] = saved.map(({ id }) => id) as [string, string, string];
const action = vi.mocked(changeOrderAction);
const answer = (...numbers: number[]): OrderResult => ({
  kind: 'saved',
  courses: pathCourses(...numbers),
});
const start = () => renderHook(() => usePathCourses(PATH_ID, saved));
type Hook = ReturnType<typeof start>['result'];
const titles = (hook: Hook) => hook.current.courses.map(({ title }) => title.slice(-1)).join('');
const toEnd = (courseId: string) => ({ kind: 'move', courseId, before: null }) as const;

beforeEach(() => {
  resetNavigation('/');
  action.mockReset();
});
afterEach(cleanup);

describe('the courses of a path while they are changed', () => {
  it('moves at once and says so once it is saved', async () => {
    let settle: (result: OrderResult) => void = () => undefined;
    action.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    const { result } = start();
    act(() => void result.current.change(toEnd(one), 'moved'));
    expect(titles(result)).toBe('231');
    expect(result.current.message).toBeNull();
    await act(async () => settle(answer(2, 3, 1)));
    expect(result.current.message).toEqual({ ok: true, text: 'moved' });
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });

  it('sends steps one after another and keeps showing the last', async () => {
    const settle: ((result: OrderResult) => void)[] = [];
    action.mockImplementation(() => new Promise((resolve) => settle.push(resolve)));
    const { result } = start();
    await act(async () => {
      void result.current.change(toEnd(one), 'first');
      void result.current.change(toEnd(two), 'second');
    });
    expect(titles(result)).toBe('312');
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => settle[0]?.(answer(2, 3, 1)));
    expect(titles(result)).toBe('312');
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => settle[1]?.(answer(3, 1, 2)));
    expect(titles(result)).toBe('312');
    expect(result.current.message).toEqual({ ok: true, text: 'second' });
  });

  it('goes back to what is saved when a step fails or no answer comes', async () => {
    action.mockResolvedValueOnce(answer(2, 3, 1)).mockRejectedValueOnce(new Error('offline'));
    const { result } = start();
    await act(async () => result.current.change(toEnd(one), 'first'));
    await act(async () => result.current.change({ kind: 'remove', courseId: three }, 'gone'));
    expect(titles(result)).toBe('231');
    expect(result.current.message?.ok).toBe(false);
  });

  it('shows added courses only once they are saved', async () => {
    action.mockResolvedValue(answer(1, 2, 3, 4));
    const { result } = start();
    const [four] = pathCourses(4);
    await act(async () =>
      result.current.change({ kind: 'add', courseIds: [four?.id ?? ''] }, 'ok'),
    );
    expect(titles(result)).toBe('1234');
  });
});
