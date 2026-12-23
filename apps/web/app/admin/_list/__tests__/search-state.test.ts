// @vitest-environment node
import { GroupsQuery } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { parseSearchState, refusedSearch, searchApiQuery, searchHref } from '../search-state';

const SHAPES = GroupsQuery.shape;
const PATH = '/admin/people/groups';

describe('a search-only list in the address', () => {
  it('reads the search and the page', () => {
    expect(parseSearchState({ q: ' sales ', after: 'abc' }, SHAPES)).toEqual({
      q: 'sales',
      after: 'abc',
    });
  });

  it('drops what the API would refuse, and takes the first of a repeated value', () => {
    expect(parseSearchState({ q: 'x'.repeat(101), after: '' }, SHAPES)).toEqual({
      q: null,
      after: null,
    });
    expect(parseSearchState({ q: ['road', 'desk'] }, SHAPES).q).toBe('road');
  });

  it('says when a search was refused, but not when there was none', () => {
    expect(refusedSearch(SHAPES.q, { q: 'x'.repeat(101) })).toBe(true);
    expect(refusedSearch(SHAPES.q, { q: '   ' })).toBe(false);
    expect(refusedSearch(SHAPES.q, {})).toBe(false);
  });

  it('writes the address with only what is set', () => {
    expect(searchHref(PATH, { q: null, after: null })).toBe(PATH);
    expect(searchHref(PATH, { q: 'road & desk', after: 'c1' })).toBe(
      `${PATH}?q=road+%26+desk&after=c1`,
    );
  });

  it('asks the API for one page, naming the page as its cursor', () => {
    expect(searchApiQuery({ q: 'road', after: 'c1' }, 50)).toBe('q=road&cursor=c1&limit=50');
    expect(searchApiQuery({ q: null, after: null }, 25)).toBe('limit=25');
  });
});
