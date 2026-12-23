import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openTestDb,
  seedOrganisation,
  seedUnit,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from './test-db.js';
import { groupRoleMappings, organisations, orgUnits } from '../schema.js';

let t: OpenTestDb;
let org: string;
let other: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  other = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const add = (row: typeof groupRoleMappings.$inferInsert) =>
  t.db.insert(groupRoleMappings).values(row);

describe('sign-in group mappings', () => {
  it('allows several grants for one path, but only one copy of each grant per organisation', async () => {
    const mapping = { organisationId: org, groupPath: '/People/Leads', role: 'manager' };
    await add(mapping);
    expect(await sqlStateOf(add(mapping))).toBe(SQLSTATE.unique);
    await add({ ...mapping, organisationId: other });
    await add({ ...mapping, role: 'author' });
    const scoped = { ...mapping, orgUnitId: await seedUnit(t.db, org) };
    await add(scoped);
    expect(await sqlStateOf(add(scoped))).toBe(SQLSTATE.unique);
    await add({ ...mapping, orgUnitId: await seedUnit(t.db, org) });
  });

  it('keeps a mapping inside its organisation and keeps IT admin off units', async () => {
    const orgUnitId = await seedUnit(t.db, other);
    const row = { groupPath: '/Staff', role: 'manager', orgUnitId };
    expect(await sqlStateOf(add({ ...row, organisationId: org }))).toBe(SQLSTATE.foreignKey);
    expect(await sqlStateOf(add({ ...row, organisationId: other, role: 'it_admin' }))).toBe(
      SQLSTATE.check,
    );
  });

  it('removes mappings with their unit or organisation without widening their scope', async () => {
    const organisationId = await seedOrganisation(t.db);
    const orgUnitId = await seedUnit(t.db, organisationId);
    const row = { organisationId, groupPath: '/Team leads', role: 'manager' };
    await add({ ...row, orgUnitId });
    await add({ ...row, groupPath: '/Managers' });
    const remaining = () =>
      t.db
        .select()
        .from(groupRoleMappings)
        .where(eq(groupRoleMappings.organisationId, organisationId));
    await t.db.delete(orgUnits).where(eq(orgUnits.id, orgUnitId));
    expect(await remaining()).toMatchObject([{ groupPath: '/Managers' }]);
    await t.db.delete(organisations).where(eq(organisations.id, organisationId));
    expect(await remaining()).toEqual([]);
  });
});
