import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { giveRoleRow } from '../../__tests__/people.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { listUnitRolesOf } from '../unit-roles.js';

let t: OpenTestDb;
let org: string;
let person: string;
let sales: string;
let support: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  person = await seedPerson(t.db, org);
  sales = await seedUnit(t.db, org, { name: 'Sales' });
  support = await seedUnit(t.db, org, { name: 'Support' });
  await giveRoleRow(t.db, org, person, 'manager', { orgUnitId: support });
  await giveRoleRow(t.db, org, person, 'manager', { orgUnitId: sales, source: 'scim' });
  await giveRoleRow(t.db, org, person, 'manager', { orgUnitId: sales });
  await giveRoleRow(t.db, org, person, 'author');
});

afterAll(async () => {
  await t.close();
});

describe('listUnitRolesOf', () => {
  it('lists each role over a unit once, by unit name, with every source that gave it', async () => {
    expect(await listUnitRolesOf(t.db, org, person)).toEqual({
      items: [
        { orgUnitId: sales, unitName: 'Sales', role: 'manager', sources: ['manual', 'scim'] },
        { orgUnitId: support, unitName: 'Support', role: 'manager', sources: ['manual'] },
      ],
      more: false,
    });
  });

  it('leaves out a role held across the whole organisation', async () => {
    const held = await listUnitRolesOf(t.db, org, person);
    expect(held?.items.map((item) => item.role)).not.toContain('author');
  });

  it('answers an empty list for a person with no role over a unit', async () => {
    const plain = await seedPerson(t.db, org);
    expect(await listUnitRolesOf(t.db, org, plain)).toEqual({ items: [], more: false });
  });

  it('stops at the limit and says there are more', async () => {
    expect(await listUnitRolesOf(t.db, org, person, 1)).toEqual({
      items: [
        { orgUnitId: sales, unitName: 'Sales', role: 'manager', sources: ['manual', 'scim'] },
      ],
      more: true,
    });
  });

  it('finds nobody for a person of another organisation', async () => {
    const elsewhere = await seedOrganisation(t.db);
    expect(await listUnitRolesOf(t.db, elsewhere, person)).toBeUndefined();
  });

  it('finds nobody for an id no one has', async () => {
    expect(await listUnitRolesOf(t.db, org, crypto.randomUUID())).toBeUndefined();
  });
});
