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

type NewRole = typeof schema.roleAssignments.$inferInsert;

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

const give = (values: NewRole) => t.db.insert(schema.roleAssignments).values(values);

const rolesOf = (userId: string) =>
  t.db.select().from(schema.roleAssignments).where(eq(schema.roleAssignments.userId, userId));

describe('a role over the whole organisation', () => {
  it('has no unit and is written by hand unless told otherwise', async () => {
    const person = await seedPerson(t.db, orgA);
    await give({ organisationId: orgA, userId: person, role: 'admin' });
    expect(await rolesOf(person)).toMatchObject([
      { role: 'admin', orgUnitId: null, source: 'manual' },
    ]);
  });

  it('cannot be given twice by the same source', async () => {
    const person = await seedPerson(t.db, orgA);
    const role = { organisationId: orgA, userId: person, role: 'admin' };
    await give(role);
    expect(await sqlStateOf(give(role))).toBe(SQLSTATE.unique);
  });

  it('can also come from a second source, so each source removes only its own', async () => {
    const person = await seedPerson(t.db, orgA);
    const role = { organisationId: orgA, userId: person, role: 'admin' };
    await give(role);
    expect(await sqlStateOf(give({ ...role, source: 'sign-in-group' }))).toBeUndefined();
  });

  it('rejects a person from another organisation', async () => {
    const outsider = await seedPerson(t.db, orgB);
    const state = await sqlStateOf(give({ organisationId: orgA, userId: outsider, role: 'admin' }));
    expect(state).toBe(SQLSTATE.foreignKey);
  });
});

describe('a role over one unit', () => {
  it('cannot be given twice on the same unit, but can on two units', async () => {
    const person = await seedPerson(t.db, orgA);
    const [first, second] = [await seedUnit(t.db, orgA), await seedUnit(t.db, orgA)];
    const role = { organisationId: orgA, userId: person, role: 'manager' };
    await give({ ...role, orgUnitId: first });
    expect(await sqlStateOf(give({ ...role, orgUnitId: first }))).toBe(SQLSTATE.unique);
    expect(await sqlStateOf(give({ ...role, orgUnitId: second }))).toBeUndefined();
  });

  it('rejects a unit from another organisation', async () => {
    const person = await seedPerson(t.db, orgA);
    const foreign = await seedUnit(t.db, orgB);
    const state = await sqlStateOf(
      give({ organisationId: orgA, userId: person, role: 'manager', orgUnitId: foreign }),
    );
    expect(state).toBe(SQLSTATE.foreignKey);
  });

  it('goes when its unit is deleted, and the organisation-wide role stays', async () => {
    const person = await seedPerson(t.db, orgA);
    const unit = await seedUnit(t.db, orgA);
    await give({ organisationId: orgA, userId: person, role: 'author' });
    await give({ organisationId: orgA, userId: person, role: 'manager', orgUnitId: unit });
    await t.db.delete(schema.orgUnits).where(eq(schema.orgUnits.id, unit));
    expect(await rolesOf(person)).toMatchObject([{ role: 'author', orgUnitId: null }]);
  });
});

describe('deleting a person', () => {
  it('removes their roles', async () => {
    const person = await seedPerson(t.db, orgA);
    await give({ organisationId: orgA, userId: person, role: 'admin' });
    await t.db.delete(schema.users).where(eq(schema.users.id, person));
    expect(await rolesOf(person)).toEqual([]);
  });
});
