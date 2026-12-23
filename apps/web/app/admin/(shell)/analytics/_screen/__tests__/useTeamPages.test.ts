import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useTeamPages } from '../useTeamPages';

const asked = { pageSize: 20, signal: new AbortController().signal };
const found = (name: string, next: string | null) =>
  Response.json({ kind: 'found', teams: [{ id: name, name, path: '' }], next });

afterEach(() => vi.unstubAllGlobals());

it('says when there are more teams, and goes on where the page before ended', async () => {
  const fetched = vi
    .fn()
    .mockResolvedValueOnce(found('North', 'second'))
    .mockResolvedValueOnce(found('South', null));
  vi.stubGlobal('fetch', fetched);
  const load = renderHook(() => useTeamPages()).result.current;
  const first = await load({ query: '', page: 1, ...asked });
  expect(first.options.map(({ label }) => label)).toEqual(['All teams', 'North']);
  expect(first.hasMore).toBe(true);
  const last = await load({ query: '', page: 2, ...asked });
  expect(last.options.map(({ label }) => label)).toEqual(['South']);
  expect(last.hasMore).toBe(false);
  expect(fetched).toHaveBeenLastCalledWith('/admin/analytics/teams?q=&after=second', {
    signal: asked.signal,
  });
});

it('fails when the teams could not be read', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ kind: 'failed' })));
  const load = renderHook(() => useTeamPages()).result.current;
  await expect(load({ query: 'a', page: 1, ...asked })).rejects.toThrow();
});
