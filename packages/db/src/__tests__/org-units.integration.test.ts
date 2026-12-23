import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from './test-db.js';
import * as schema from '../schema.js';

let t: OpenTestDb;
let orgA: string;
let orgB: string;

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const addMember = (organisationId: string, orgUnitId: string, userId: string) =>
  t.db.insert(schema.orgUnitMembers).values({ organisationId, orgUnitId, userId });

const membersOf = (orgUnitId: string) =>
  t.db.select().from(schema.orgUnitMembers).where(eq(schema.orgUnitMembers.orgUnitId, orgUnitId));

describe('the tree', () => {
  it('nests a team under a division of the same organisation', async () => {
    const division = await seedUnit(t.db, orgA, { kind: 'division' });
    const team = await seedUnit(t.db, orgA, { parentId: division });
    const [row] = await t.db.select().from(schema.orgUnits).where(eq(schema.orgUnits.id, team));
    expect(row).toMatchObject({ parentId: division, kind: 'team', organisationId: orgA });
  });

  it('rejects a parent from another organisation', async () => {
    const foreign = await seedUnit(t.db, orgB);
    const state = await sqlStateOf(
      t.db.insert(schema.orgUnits).values({
        organisationId: orgA,
        kind: 'team',
        name: 'crossing',
        parentId: foreign,
      }),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });

  it('rejects a unit as its own parent', async () => {
    const unit = await seedUnit(t.db, orgA);
    const state = await sqlStateOf(
      t.db.update(schema.orgUnits).set({ parentId: unit }).where(eq(schema.orgUnits.id, unit)),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it('rejects a kind outside division and team', async () => {
    const state = await sqlStateOf(
      t.db
        .insert(schema.orgUnits)
        .values({ organisationId: orgA, kind: 'squad' as never, name: 'odd' }),
    );
    expect(state).toBe(SQLSTATE.check);
  });

  it('refuses to delete a unit that still has children', async () => {
    const parent = await seedUnit(t.db, orgA);
    await seedUnit(t.db, orgA, { parentId: parent });
    const state = await sqlStateOf(
      t.db.delete(schema.orgUnits).where(eq(schema.orgUnits.id, parent)),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });
});

describe('source id', () => {
  const synced = (organisationId: string, source: string, sourceId: string) =>
    t.db
      .insert(schema.orgUnits)
      .values({ organisationId, kind: 'team', name: 'synced', source, sourceId });

  it('cannot repeat for one source in one organisation', async () => {
    await synced(orgA, 'hr', 'unit-1');
    expect(await sqlStateOf(synced(orgA, 'hr', 'unit-1'))).toBe(SQLSTATE.unique);
  });

  it('can repeat for another source or another organisation', async () => {
    await synced(orgA, 'hr', 'unit-2');
    expect(await sqlStateOf(synced(orgA, 'scim', 'unit-2'))).toBeUndefined();
    expect(await sqlStateOf(synced(orgB, 'hr', 'unit-2'))).toBeUndefined();
  });

  it('is empty on units made by hand, and many can be', async () => {
    const first = await seedUnit(t.db, orgA);
    const state = await sqlStateOf(
      t.db.insert(schema.orgUnits).values({ organisationId: orgA, kind: 'team', name: 'by hand' }),
    );
    const rows = await t.db.select().from(schema.orgUnits).where(eq(schema.orgUnits.id, first));
    expect(rows).toMatchObject([{ source: 'manual', sourceId: null }]);
    expect(state).toBeUndefined();
  });
});

describe('members', () => {
  it('rejects a person from another organisation', async () => {
    const unit = await seedUnit(t.db, orgA);
    const outsider = await seedPerson(t.db, orgB);
    expect(await sqlStateOf(addMember(orgA, unit, outsider))).toBe(SQLSTATE.foreignKey);
    expect(await sqlStateOf(addMember(orgB, unit, outsider))).toBe(SQLSTATE.foreignKey);
  });

  it('holds a person once per unit, and in more than one unit', async () => {
    const [first, second] = [await seedUnit(t.db, orgA), await seedUnit(t.db, orgA)];
    const person = await seedPerson(t.db, orgA);
    await addMember(orgA, first, person);
    expect(await sqlStateOf(addMember(orgA, first, person))).toBe(SQLSTATE.unique);
    expect(await sqlStateOf(addMember(orgA, second, person))).toBeUndefined();
  });

  it('records who wrote the membership, by hand unless told otherwise', async () => {
    const unit = await seedUnit(t.db, orgA);
    const person = await seedPerson(t.db, orgA);
    await addMember(orgA, unit, person);
    expect(await membersOf(unit)).toMatchObject([{ source: 'manual' }]);
  });

  it('go when their person is deleted', async () => {
    const unit = await seedUnit(t.db, orgA);
    const person = await seedPerson(t.db, orgA);
    await addMember(orgA, unit, person);
    await t.db.delete(schema.users).where(eq(schema.users.id, person));
    expect(await membersOf(unit)).toEqual([]);
  });

  it('go when their unit is deleted', async () => {
    const unit = await seedUnit(t.db, orgA);
    const person = await seedPerson(t.db, orgA);
    await addMember(orgA, unit, person);
    await t.db.delete(schema.orgUnits).where(eq(schema.orgUnits.id, unit));
    expect(await membersOf(unit)).toEqual([]);
  });
});

describe('deleting an organisation', () => {
  it('removes its whole tree, members and roles in one go', async () => {
    const org = await seedOrganisation(t.db);
    const division = await seedUnit(t.db, org, { kind: 'division' });
    const team = await seedUnit(t.db, org, { parentId: division });
    const person = await seedPerson(t.db, org);
    await addMember(org, team, person);
    await t.db.insert(schema.roleAssignments).values([
      { organisationId: org, userId: person, role: 'admin' },
      { organisationId: org, userId: person, role: 'manager', orgUnitId: division },
    ]);

    const state = await sqlStateOf(
      t.db.delete(schema.organisations).where(eq(schema.organisations.id, org)),
    );

    expect(state).toBeUndefined();
    const left = await Promise.all([
      t.db.select().from(schema.orgUnits).where(eq(schema.orgUnits.organisationId, org)),
      t.db.select().from(schema.users).where(eq(schema.users.organisationId, org)),
      membersOf(team),
      t.db
        .select()
        .from(schema.roleAssignments)
        .where(eq(schema.roleAssignments.organisationId, org)),
    ]);
    expect(left).toEqual([[], [], [], []]);
  });
});
