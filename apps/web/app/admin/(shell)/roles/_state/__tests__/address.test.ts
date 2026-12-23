import { describe, expect, it } from 'vitest';
import {
  countQuery,
  holdersQuery,
  parseRolesState,
  rolesHref,
  unitManagersHref,
  type RolesState,
} from '../address';

const UNIT = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03';
const state = (change: Partial<RolesState> = {}): RolesState => ({
  role: 'it_admin',
  after: null,
  unit: null,
  ...change,
});

describe('the roles address', () => {
  it('starts at the first role, the first page and no unit', () => {
    expect(parseRolesState({})).toEqual(state());
  });

  it('reads a role, a page and a unit', () => {
    expect(parseRolesState({ role: 'author', after: 'abc', unit: UNIT })).toEqual(
      state({ role: 'author', after: 'abc', unit: UNIT }),
    );
  });

  it.each([
    ['a role that does not exist', { role: 'owner' }],
    ['a role named like an object member', { role: 'constructor' }],
    ['a unit that is not an id', { unit: 'sales' }],
    ['an empty cursor', { after: '' }],
    ['a cursor longer than the API takes', { after: 'c'.repeat(2049) }],
  ])('drops %s', (_what, params) => {
    expect(parseRolesState(params)).toEqual(state());
  });

  it('takes the first of a value given twice', () => {
    expect(parseRolesState({ role: ['manager', 'admin'] }).role).toBe('manager');
  });

  it('reads a unit id in any case as the same unit', () => {
    expect(parseRolesState({ unit: UNIT.toUpperCase() }).unit).toBe(UNIT);
  });

  it('writes the plain path for the first role and page', () => {
    expect(rolesHref(state())).toBe('/admin/roles');
  });

  it('writes what differs from the start, and reads back the same', () => {
    const wanted = state({ role: 'manager', after: 'x+y/z', unit: UNIT });
    const href = rolesHref(wanted);
    const params = Object.fromEntries(new URL(href, 'http://web').searchParams);
    expect(parseRolesState(params)).toEqual(wanted);
  });

  it('leads straight to the managers of one unit, wherever they sit on the page', () => {
    const href = unitManagersHref(UNIT);
    expect(href).toBe(`/admin/roles?unit=${UNIT}#managers-over-a-unit`);
    const params = Object.fromEntries(new URL(href, 'http://web').searchParams);
    expect(parseRolesState(params)).toEqual(state({ unit: UNIT }));
  });

  it('asks the API for one page of the role, from the cursor', () => {
    const query = new URLSearchParams(holdersQuery(state({ role: 'author', after: 'abc' })));
    expect(Object.fromEntries(query)).toEqual({ role: 'author', cursor: 'abc', limit: '50' });
  });

  it('counts up to one hundred holders', () => {
    expect(countQuery('admin')).toBe('role=admin&limit=100');
  });
});
