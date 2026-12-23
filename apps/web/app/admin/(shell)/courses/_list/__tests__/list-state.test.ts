import { describe, expect, it } from 'vitest';
import {
  COURSES_PATH,
  hasFilters,
  listHref,
  parseListState,
  PROGRESS_PATH,
  searchRefused,
  toApiQuery,
  withFilters,
  type ListState,
} from '../list-state';

const EMPTY: ListState = {
  q: null,
  status: null,
  type: null,
  category: null,
  after: null,
  look: 'cards',
};

describe('the courses list address', () => {
  it('reads a search, the filters and the page', () => {
    expect(
      parseListState({
        q: ' price ',
        status: 'draft',
        type: 'video',
        category: 'Sales',
        after: 'abc',
      }),
    ).toEqual({
      q: 'price',
      status: 'draft',
      type: 'video',
      category: 'Sales',
      after: 'abc',
      look: 'cards',
    });
  });

  it('drops what the API would refuse, so a mistyped address still shows a list', () => {
    expect(
      parseListState({ q: 'x'.repeat(101), status: 'archived', type: 'podcast', after: '' }),
    ).toEqual(EMPTY);
    expect(searchRefused({ q: 'x'.repeat(101) })).toBe(true);
    expect(searchRefused({ q: '   ' })).toBe(false);
    expect(searchRefused({ q: 'price' })).toBe(false);
  });

  it('takes the first of a repeated value', () => {
    expect(parseListState({ status: ['published', 'draft'] }).status).toBe('published');
  });

  it('writes the address back, the bare path for no state', () => {
    expect(listHref(EMPTY)).toBe(COURSES_PATH);
    expect(listHref({ ...EMPTY, q: 'a b', status: 'published', after: 'c' })).toBe(
      `${COURSES_PATH}?q=a+b&status=published&after=c`,
    );
  });

  it('keeps the look in the address, cards when it says nothing it knows', () => {
    expect(parseListState({ view: 'list' }).look).toBe('list');
    expect(parseListState({ view: 'tiles' }).look).toBe('cards');
    expect(listHref({ ...EMPTY, look: 'list' })).toBe(`${COURSES_PATH}?view=list`);
  });

  it('starts the progress report as rows', () => {
    expect(parseListState({}, PROGRESS_PATH).look).toBe('list');
    expect(listHref({ ...EMPTY, look: 'list' }, PROGRESS_PATH)).toBe(PROGRESS_PATH);
    expect(listHref(EMPTY, PROGRESS_PATH)).toBe(`${PROGRESS_PATH}?view=cards`);
  });

  it('asks the API in its own words, one page at a time', () => {
    expect(
      toApiQuery({
        q: 'price',
        status: 'published',
        type: 'link',
        category: 'Sales',
        after: 'c',
        look: 'list',
      }),
    ).toBe('search=price&published=true&kind=link&category=Sales&cursor=c&limit=24');
    expect(toApiQuery({ ...EMPTY, status: 'draft' })).toBe('published=false&limit=24');
  });

  it('tells the courses without a category from every course', () => {
    const without = parseListState({ category: '' });
    expect(without.category).toBe('');
    expect(hasFilters(without)).toBe(true);
    expect(listHref(without)).toBe(`${COURSES_PATH}?category=`);
    expect(toApiQuery(without)).toBe('category=&limit=24');
  });

  it('starts again at the first page when a search or filter changes', () => {
    const state = { ...EMPTY, after: 'c' };
    expect(withFilters(state, { q: 'new' })).toEqual({ ...EMPTY, q: 'new' });
    expect(hasFilters(state)).toBe(false);
    expect(hasFilters({ ...EMPTY, type: 'video' })).toBe(true);
  });
});
