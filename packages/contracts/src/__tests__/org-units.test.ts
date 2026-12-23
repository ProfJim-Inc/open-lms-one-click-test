import { describe, expect, it } from 'vitest';
import {
  CreateOrgUnitBody,
  GiveUnitRoleParams,
  ListOrgUnitMembersQuery,
  ListOrgUnitsQuery,
  OrgUnitName,
  RemoveUnitRoleParams,
  UpdateOrgUnitBody,
} from '../org-units.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const accepts = (shape: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  shape.safeParse(value).success;

describe('a unit name', () => {
  it('is trimmed', () => {
    expect(OrgUnitName.parse('  Sales  ')).toBe('Sales');
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['longer than 200 characters', 'n'.repeat(201)],
    ['holding a line break', 'Sales\nEMEA'],
    ['holding a tab', 'Sales\tEMEA'],
    ['holding a NUL', 'Sales\u0000'],
    ['holding a line separator', 'Sales\u2028EMEA'],
    ['holding a paragraph separator', 'Sales\u2029EMEA'],
  ])('cannot be %s', (_what, name) => {
    expect(accepts(OrgUnitName, name)).toBe(false);
  });

  it('can be 200 characters, counted after trimming', () => {
    expect(accepts(OrgUnitName, ` ${'n'.repeat(200)} `)).toBe(true);
  });

  it('can hold spaces of any kind inside, and loses a line separator at its ends', () => {
    expect(OrgUnitName.parse('\u2028Sales EMEA\u00A0North\u2029')).toBe('Sales EMEA\u00A0North');
  });

  it('can hold letters of any script, and punctuation', () => {
    expect(accepts(OrgUnitName, 'Vertrieb & Außendienst – 東京 (R&D)')).toBe(true);
  });
});

describe('creating a unit', () => {
  it('needs a name and a kind, and may sit at the top', () => {
    expect(CreateOrgUnitBody.parse({ name: 'Sales', kind: 'team' })).toEqual({
      name: 'Sales',
      kind: 'team',
    });
  });

  it('takes a parent, or null for the top', () => {
    expect(accepts(CreateOrgUnitBody, { name: 'Sales', kind: 'team', parentId: ID })).toBe(true);
    expect(accepts(CreateOrgUnitBody, { name: 'Sales', kind: 'team', parentId: null })).toBe(true);
  });

  it.each([
    ['a kind outside division and team', { name: 'Sales', kind: 'squad' }],
    ['a parent that is not an id', { name: 'Sales', kind: 'team', parentId: 'top' }],
    ['a field it does not know', { name: 'Sales', kind: 'team', source: 'hr' }],
    ['no kind', { name: 'Sales' }],
  ])('refuses %s', (_what, body) => {
    expect(accepts(CreateOrgUnitBody, body)).toBe(false);
  });
});

describe('changing a unit', () => {
  it.each([[{ name: 'New' }], [{ kind: 'division' }], [{ parentId: ID }], [{ parentId: null }]])(
    'takes %j alone',
    (body) => {
      expect(accepts(UpdateOrgUnitBody, body)).toBe(true);
    },
  );

  it('refuses a body that changes nothing', () => {
    expect(accepts(UpdateOrgUnitBody, {})).toBe(false);
  });

  it.each([[{ source: 'manual' }], [{ id: ID }], [{ organisationId: ID }]])(
    'refuses %j, which cannot be changed',
    (body) => {
      expect(accepts(UpdateOrgUnitBody, { name: 'x', ...body })).toBe(false);
    },
  );
});

describe('listing', () => {
  it('gives 25 at a time unless asked', () => {
    expect(ListOrgUnitsQuery.parse({}).limit).toBe(25);
  });

  it.each(['0', '101', '2.5', 'many', '-1'])('refuses a page size of %s', (limit) => {
    expect(accepts(ListOrgUnitsQuery, { limit })).toBe(false);
  });

  it('takes a page size of 100', () => {
    expect(ListOrgUnitsQuery.parse({ limit: '100' }).limit).toBe(100);
  });

  it.each([
    ['a search text longer than 100 characters', { q: 'q'.repeat(101) }],
    ['an empty search text', { q: ' ' }],
    ['a search text holding a NUL', { q: 'a\u0000b' }],
    ['a cursor longer than 4096 characters', { cursor: 'c'.repeat(4097) }],
    ['a parent that is not an id', { parentId: 'x' }],
    ['a field it does not know', { organisationId: ID }],
    ['a search text sent twice', { q: ['a', 'b'] }],
  ])('refuses %s', (_what, query) => {
    expect(accepts(ListOrgUnitsQuery, query)).toBe(false);
  });

  it('lists only the unit itself unless the units below are asked for', () => {
    expect(ListOrgUnitMembersQuery.parse({}).descendants).toBe(false);
    expect(ListOrgUnitMembersQuery.parse({ descendants: 'true' }).descendants).toBe(true);
  });

  it('refuses anything but true or false for the units below', () => {
    expect(accepts(ListOrgUnitMembersQuery, { descendants: '1' })).toBe(false);
  });
});

describe('a role over a unit', () => {
  const params = (role: string) => ({ id: ID, userId: ID, role });

  it('can be given as manager', () => {
    expect(accepts(GiveUnitRoleParams, params('manager'))).toBe(true);
  });

  it.each(['it_admin', 'admin', 'author', 'auditor', 'owner', '__proto__'])(
    'cannot be given as %s',
    (role) => {
      expect(accepts(GiveUnitRoleParams, params(role))).toBe(false);
    },
  );

  it.each(['it_admin', 'admin', 'author', 'manager', 'auditor'])('can be removed as %s', (role) => {
    expect(accepts(RemoveUnitRoleParams, params(role))).toBe(true);
  });

  it('cannot be removed under a name that is not a role', () => {
    expect(accepts(RemoveUnitRoleParams, params('owner'))).toBe(false);
  });
});
