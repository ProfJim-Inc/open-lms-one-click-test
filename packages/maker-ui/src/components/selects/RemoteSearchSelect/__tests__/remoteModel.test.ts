import { describe, expect, it } from 'vitest';
import { initialRemoteState, isEndOfList, remoteReducer, remoteView } from '../remoteModel';
import type { RemoteAction, RemoteState } from '../remoteModel';

const page = (n: number, hasMore = false, total?: number) => ({
  options: Array.from({ length: n }, (_, i) => ({ value: `v${i}`, label: `Item ${i}` })),
  hasMore,
  total,
});

function run(...actions: RemoteAction[]): RemoteState {
  return actions.reduce(remoteReducer, initialRemoteState);
}

describe('remoteReducer', () => {
  it('settles the latest request', () => {
    const state = run(
      { type: 'start', request: 1 },
      { type: 'success', request: 1, page: page(3, true, 46) },
    );
    expect(state).toMatchObject({ status: 'ready', hasMore: true, total: 46 });
    expect(state.options).toHaveLength(3);
  });

  it('drops a stale success that arrives after a newer start', () => {
    const state = run(
      { type: 'start', request: 1 },
      { type: 'start', request: 2 },
      { type: 'success', request: 1, page: page(9) },
    );
    expect(state.status).toBe('loading');
    expect(state.options).toHaveLength(0);
  });

  it('drops a stale failure too', () => {
    const state = run(
      { type: 'start', request: 1 },
      { type: 'start', request: 2 },
      { type: 'failure', request: 1, error: new Error('old') },
    );
    expect(state.status).toBe('loading');
  });

  it('keeps the previous options while the next page loads', () => {
    const state = run(
      { type: 'start', request: 1 },
      { type: 'success', request: 1, page: page(2) },
      { type: 'start', request: 2 },
    );
    expect(state.options).toHaveLength(2);
    expect(state.status).toBe('loading');
  });

  it('records a failure and clears it on retry', () => {
    const failed = run({ type: 'start', request: 1 }, { type: 'failure', request: 1, error: 'x' });
    expect(failed).toMatchObject({ status: 'error', error: 'x' });
    expect(remoteReducer(failed, { type: 'start', request: 2 }).error).toBeNull();
  });

  it('treats a missing total as unknown', () => {
    const state = run(
      { type: 'start', request: 1 },
      { type: 'success', request: 1, page: page(1) },
    );
    expect(state.total).toBeNull();
  });
});

describe('remoteView and isEndOfList', () => {
  it.each([
    [run(), 'loading', false],
    [run({ type: 'start', request: 1 }), 'loading', false],
    [run({ type: 'start', request: 1 }, { type: 'failure', request: 1, error: 1 }), 'error', false],
    [
      run({ type: 'start', request: 1 }, { type: 'success', request: 1, page: page(0) }),
      'empty',
      false,
    ],
    [
      run({ type: 'start', request: 1 }, { type: 'success', request: 1, page: page(4, true) }),
      'list',
      false,
    ],
    [
      run({ type: 'start', request: 1 }, { type: 'success', request: 1, page: page(4) }),
      'list',
      true,
    ],
  ] as const)('state %# shows %s (end %s)', (state, view, end) => {
    expect(remoteView(state)).toBe(view);
    expect(isEndOfList(state)).toBe(end);
  });
});
