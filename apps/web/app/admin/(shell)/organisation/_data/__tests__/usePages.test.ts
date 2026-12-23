import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askData, type DataQuery } from '../client';
import { usePages } from '../usePages';

vi.mock('../client', () => ({ askData: vi.fn() }));

const page = (items: string[], nextCursor: string | null = null) =>
  ({ ok: true, data: { items, nextCursor } }) as const;
const DOWN = { ok: false, problem: 'network', requestId: null } as const;
const query = (q: string): DataQuery => ({ view: 'units', q });

afterEach(() => vi.resetAllMocks());

describe('a list read page by page', () => {
  it('tries a failed new search again from its start, not from the page of the old one', async () => {
    vi.mocked(askData).mockResolvedValueOnce(page(['North'], 'old-2'));
    const { result, rerender } = renderHook(({ q }) => usePages<string>(query(q)), {
      initialProps: { q: 'north' },
    });
    await waitFor(() => expect(result.current.items).toEqual(['North']));

    vi.mocked(askData).mockResolvedValueOnce(DOWN);
    rerender({ q: 'south' });
    await waitFor(() => expect(result.current.status).toBe('failed'));

    vi.mocked(askData).mockResolvedValueOnce(page(['South']));
    act(() => result.current.more());
    await waitFor(() => expect(result.current.items).toEqual(['South']));
    expect(vi.mocked(askData).mock.lastCall?.[0]).toEqual(query('south'));
  });

  it('tries a failed further page again and adds it to the ones before', async () => {
    vi.mocked(askData)
      .mockResolvedValueOnce(page(['A'], 'p2'))
      .mockResolvedValueOnce(DOWN);
    const { result } = renderHook(() => usePages<string>(query('a')));
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    act(() => result.current.more());
    await waitFor(() => expect(result.current.status).toBe('failed'));

    vi.mocked(askData).mockResolvedValueOnce(page(['B']));
    act(() => result.current.more());
    await waitFor(() => expect(result.current.items).toEqual(['A', 'B']));
    expect(vi.mocked(askData).mock.lastCall?.[0]).toEqual({ ...query('a'), cursor: 'p2' });
  });

  it('reads the list again from its first page when asked, dropping the pages it held', async () => {
    vi.mocked(askData)
      .mockResolvedValueOnce(page(['A'], 'p2'))
      .mockResolvedValueOnce(page(['B']));
    const { result } = renderHook(() => usePages<string>(query('a')));
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    act(() => result.current.more());
    await waitFor(() => expect(result.current.items).toEqual(['A', 'B']));

    vi.mocked(askData).mockResolvedValueOnce(page(['A2'], 'p2'));
    act(() => result.current.again());
    await waitFor(() => expect(result.current.items).toEqual(['A2']));
    expect(vi.mocked(askData).mock.lastCall?.[0]).toEqual(query('a'));
  });
});
