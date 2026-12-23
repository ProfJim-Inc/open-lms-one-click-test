import { describe, expect, it } from 'vitest';
import {
  isFiltered,
  libraryApiQuery,
  libraryHref,
  librarySearchRefused,
  parseLibraryState,
  withFilters,
} from '../library-state';

const FIRST = { q: null, type: null, after: null, all: false };

describe('the address of the library', () => {
  it('starts with the first few items', () => {
    expect(parseLibraryState({})).toEqual(FIRST);
    expect(libraryHref(FIRST)).toBe('/admin/courses/library');
    expect(libraryApiQuery(FIRST)).toBe('limit=6');
  });

  it('reads back what it wrote', () => {
    const state = { q: 'price talk', type: 'coach', after: 'abc', all: true } as const;
    const href = libraryHref(state);
    expect(href).toBe('/admin/courses/library?q=price+talk&type=coach&show=all&after=abc');
    expect(parseLibraryState(Object.fromEntries(new URLSearchParams(href.split('?')[1])))).toEqual(
      state,
    );
    expect(libraryApiQuery(state)).toBe('search=price+talk&kind=coach&cursor=abc&limit=24');
  });

  it('is the full list when it names a page', () => {
    expect(parseLibraryState({ after: 'abc' }).all).toBe(true);
  });

  it('drops what the API would refuse', () => {
    const long = 'x'.repeat(101);
    expect(parseLibraryState({ q: long, type: 'scorm' })).toEqual(FIRST);
    expect(librarySearchRefused({ q: long })).toBe(true);
    expect(librarySearchRefused({ q: 'price' })).toBe(false);
  });

  it('starts again with the first few after a new search or type', () => {
    const changed = withFilters({ q: 'a', type: null, after: 'abc', all: true }, { type: 'video' });
    expect(changed).toEqual({ q: 'a', type: 'video', after: null, all: false });
    expect([isFiltered(changed), isFiltered(FIRST)]).toEqual([true, false]);
  });
});
