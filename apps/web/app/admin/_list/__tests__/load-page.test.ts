// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { loadPage } from '../load-page';

const FIRST = { q: 'road', after: null };
const LATER = { q: 'road', after: 'c9' };
const page = { ok: true as const, data: { items: ['a'], nextCursor: 'c2' } };

describe('loading one page of a list', () => {
  it('hands back the rows and where the next page starts', async () => {
    expect(await loadPage(FIRST, async () => page)).toEqual({
      kind: 'rows',
      state: FIRST,
      rows: ['a'],
      next: 'c2',
      recovered: false,
    });
  });

  it('starts again at the first page when only the page link was refused', async () => {
    const ask = vi.fn(async (state: typeof LATER | typeof FIRST) =>
      state.after === null
        ? page
        : { ok: false as const, kind: 'invalid' as const, paths: ['query.cursor'] },
    );
    expect(await loadPage<{ q: string; after: string | null }, string>(LATER, ask)).toMatchObject({
      kind: 'rows',
      state: FIRST,
      recovered: true,
    });
  });

  it('says why when the search itself was refused', async () => {
    const refused = { ok: false as const, kind: 'invalid' as const, paths: ['query.q'] };
    expect(await loadPage(LATER, async () => refused)).toEqual({
      kind: 'problem',
      state: LATER,
      problem: { kind: 'search' },
    });
  });
});
