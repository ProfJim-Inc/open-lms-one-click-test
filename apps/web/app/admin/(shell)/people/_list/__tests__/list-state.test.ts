// @vitest-environment node
import { PEOPLE_LIMITS } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import {
  filterKey,
  hasFilters,
  listHref,
  parseListState,
  toApiQuery,
  withFilters,
  type ListState,
} from '../list-state';

const EMPTY: ListState = { q: null, status: null, role: null, after: null };
const state = (given: Partial<ListState>): ListState => ({ ...EMPTY, ...given });

describe('reading the list state from the address', () => {
  it('is empty for an address with nothing in it', () => {
    expect(parseListState({})).toEqual(EMPTY);
  });

  it('reads the search, both filters and the page position', () => {
    const read = parseListState({ q: 'rao', status: 'invited', role: 'manager', after: 'abc' });
    expect(read).toEqual({ q: 'rao', status: 'invited', role: 'manager', after: 'abc' });
  });

  it('trims the search, as the API will', () => {
    expect(parseListState({ q: '  rao ' }).q).toBe('rao');
  });

  it('drops a search of only spaces', () => {
    expect(parseListState({ q: '   ' }).q).toBeNull();
  });

  it('drops a search longer than the API takes', () => {
    expect(parseListState({ q: 'a'.repeat(PEOPLE_LIMITS.search + 1) }).q).toBeNull();
  });

  it('drops a search with a control character', () => {
    expect(parseListState({ q: 'ra\u0000o' }).q).toBeNull();
  });

  it('drops a status the API does not have', () => {
    expect(parseListState({ status: 'gone' }).status).toBeNull();
  });

  it('drops a role the API does not have', () => {
    expect(parseListState({ role: 'owner' }).role).toBeNull();
  });

  it('drops a page position longer than the API takes', () => {
    expect(parseListState({ after: 'a'.repeat(PEOPLE_LIMITS.cursor + 1) }).after).toBeNull();
  });

  it('takes the first value when the address repeats a name', () => {
    expect(parseListState({ status: ['active', 'invited'] }).status).toBe('active');
  });
});

describe('writing the list state to the address', () => {
  it('is the bare page for an empty state', () => {
    expect(listHref(EMPTY)).toBe('/admin/people');
  });

  it('names only what is set, always in the same order', () => {
    const href = listHref(state({ after: 'abc', role: 'author', q: 'a b&c', status: 'active' }));
    expect(href).toBe('/admin/people?q=a+b%26c&status=active&role=author&after=abc');
  });

  it('reads back what it wrote', () => {
    const written = state({
      q: 'd’Arcy & co',
      status: 'deactivated',
      role: 'it_admin',
      after: 'x_y-z',
    });
    const params = Object.fromEntries(new URL(listHref(written), 'http://web').searchParams);
    expect(parseListState(params)).toEqual(written);
  });
});

describe('changing the search or a filter', () => {
  it('goes back to the first page', () => {
    expect(withFilters(state({ after: 'abc' }), { q: 'rao' })).toEqual(state({ q: 'rao' }));
  });

  it('keeps the filters it was not asked to change', () => {
    const changed = withFilters(state({ q: 'rao', role: 'author' }), { status: 'invited' });
    expect(changed).toEqual(state({ q: 'rao', role: 'author', status: 'invited' }));
  });

  it('clears a filter set to nothing', () => {
    expect(withFilters(state({ status: 'invited' }), { status: null })).toEqual(EMPTY);
  });
});

describe('what the list state says', () => {
  it.each<[string, Partial<ListState>, boolean]>([
    ['nothing set', {}, false],
    ['only a page position', { after: 'abc' }, false],
    ['a search', { q: 'rao' }, true],
    ['a status', { status: 'active' }, true],
    ['a role', { role: 'admin' }, true],
  ])('has filters with %s: %s', (_name, given, expected) => {
    expect(hasFilters(state(given))).toBe(expected);
  });

  it('gives two pages of one search the same filter key', () => {
    expect(filterKey(state({ q: 'rao', after: 'abc' }))).toBe(filterKey(state({ q: 'rao' })));
  });

  it('gives two searches different filter keys', () => {
    expect(filterKey(state({ q: 'rao' }))).not.toBe(filterKey(state({ q: 'ra' })));
  });

  it('asks the API for one page of the fixed size, from the page position', () => {
    const query = toApiQuery(state({ q: 'rao', status: 'active', role: 'author', after: 'abc' }));
    expect(query).toBe('q=rao&status=active&role=author&cursor=abc&limit=50');
  });

  it('asks the API for the first page with nothing else set', () => {
    expect(toApiQuery(EMPTY)).toBe('limit=50');
  });
});
