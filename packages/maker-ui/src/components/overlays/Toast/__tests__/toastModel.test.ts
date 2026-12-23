import { describe, expect, it } from 'vitest';
import { addToast, byPoliteness, removeToast, toToast } from '../toastModel';
import type { ToastItem } from '../Toast.types';

const item = (id: string, tone: ToastItem['tone'] = 'success'): ToastItem => ({
  id,
  message: id,
  tone,
  duration: 5000,
});

describe('toToast', () => {
  it.each([
    [{ message: 'Saved' }, 'success', 5000],
    [{ message: 'Saved', tone: 'info' as const }, 'info', 5000],
    [{ message: 'Failed', tone: 'error' as const }, 'error', 8000],
    [
      { message: 'Archived', action: { label: 'Undo', onAction: () => undefined } },
      'success',
      8000,
    ],
    [{ message: 'Saved', duration: 1200 }, 'success', 1200],
    [{ message: 'Saved', duration: null }, 'success', null],
  ])('%o → %s for %s ms', (options, tone, duration) => {
    expect(toToast('t1', options)).toMatchObject({ id: 't1', tone, duration });
  });
});

describe('addToast', () => {
  it('appends and drops the oldest beyond the cap', () => {
    const list = [item('a'), item('b'), item('c')];
    expect(addToast(list, item('d'), 3).map((t) => t.id)).toEqual(['b', 'c', 'd']);
    expect(addToast(list, item('d'), 5).map((t) => t.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('keeps at least one toast for a cap below one', () => {
    expect(addToast([item('a')], item('b'), 0).map((t) => t.id)).toEqual(['b']);
  });
});

describe('removeToast', () => {
  it('removes by id and ignores unknown ids', () => {
    const list = [item('a'), item('b')];
    expect(removeToast(list, 'a').map((t) => t.id)).toEqual(['b']);
    expect(removeToast(list, 'zzz')).toEqual(list);
  });
});

describe('byPoliteness', () => {
  it('splits errors (assertive) from the rest (polite), keeping order', () => {
    const split = byPoliteness([item('a'), item('b', 'error'), item('c', 'info')]);
    expect(split.assertive.map((t) => t.id)).toEqual(['b']);
    expect(split.polite.map((t) => t.id)).toEqual(['a', 'c']);
  });
});
