// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATH_ID } from '../../../../../../../test/learning-paths';
import type { ApiResult } from '../../../../../../_api/admin-call';
import { fetchPaths, fetchReportedPaths } from '../../../../../../_api/learning-paths';
import { parsePathsState, parseReportsState } from '../list-state';
import { loadPaths, loadReportedPaths } from '../load';

vi.mock('../../../../../../_api/learning-paths', () => ({
  fetchPaths: vi.fn(),
  fetchReportedPaths: vi.fn(),
}));

const none: ApiResult<{ items: never[]; nextCursor: null }> = {
  ok: true,
  data: { items: [], nextCursor: null },
};

beforeEach(() => {
  vi.mocked(fetchPaths).mockReset().mockResolvedValue(none);
  vi.mocked(fetchReportedPaths).mockReset().mockResolvedValue(none);
});

describe('one page of learning paths', () => {
  it('asks for the search and the page in the address, and for no filter of courses', async () => {
    await loadPaths(parsePathsState({ q: 'sell', after: 'n1', status: 'draft', type: 'link' }));
    expect(fetchPaths).toHaveBeenCalledWith('search=sell&cursor=n1&limit=24');
  });

  it('says so when a stale page link gave the first page', async () => {
    vi.mocked(fetchPaths).mockResolvedValueOnce({
      ok: false,
      kind: 'invalid',
      paths: ['query.cursor'],
    });
    expect(await loadPaths(parsePathsState({ after: 'old' }))).toMatchObject({
      kind: 'paths',
      recovered: true,
      state: { after: null },
    });
  });

  it('is the paths people have, for someone who reads progress', async () => {
    const items = [{ id: PATH_ID, title: 'Selling' }];
    vi.mocked(fetchReportedPaths).mockResolvedValue({
      ok: true,
      data: { items, nextCursor: null },
    });
    expect(await loadReportedPaths(parseReportsState({ q: 'sell' }))).toMatchObject({
      paths: items,
    });
    expect(fetchReportedPaths).toHaveBeenCalledWith('limit=24');
    expect(fetchPaths).not.toHaveBeenCalled();
  });
});
