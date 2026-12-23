// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aLibraryItem, LIBRARY_ITEM_ID } from '../../../../../../test/library';
import { fetchLibrary } from '../../../../../_api/library';
import { loadLibrary } from '../load';

vi.mock('../../../../../_api/library', () => ({ fetchLibrary: vi.fn() }));

const FIRST = { q: null, type: null, after: null, all: false };
const page = {
  ok: true as const,
  data: { items: [aLibraryItem()], nextCursor: 'next-1', total: 16 },
};

beforeEach(() => void vi.mocked(fetchLibrary).mockReset());

describe('loading the library', () => {
  it('hands on only what a card shows, with the total', async () => {
    vi.mocked(fetchLibrary).mockResolvedValue(page);
    expect(await loadLibrary(FIRST)).toEqual({
      kind: 'rows',
      state: FIRST,
      rows: [{ id: LIBRARY_ITEM_ID, title: 'Our pricing page', kind: 'link', thumbnailUrl: null }],
      next: 'next-1',
      recovered: false,
      total: 16,
    });
  });

  it('starts again from the first page when only the page link went stale', async () => {
    vi.mocked(fetchLibrary)
      .mockResolvedValueOnce({ ok: false, kind: 'invalid', paths: ['query.cursor'] })
      .mockResolvedValueOnce(page);
    const view = await loadLibrary({ ...FIRST, after: 'old', all: true });
    expect(view).toMatchObject({ kind: 'rows', recovered: true, total: 16 });
    expect(vi.mocked(fetchLibrary).mock.calls).toEqual([['cursor=old&limit=24'], ['limit=24']]);
  });

  it('says why when there is no answer', async () => {
    vi.mocked(fetchLibrary).mockResolvedValue({ ok: false, kind: 'forbidden' });
    expect(await loadLibrary(FIRST)).toMatchObject({
      kind: 'problem',
      problem: { kind: 'forbidden' },
    });
  });
});
