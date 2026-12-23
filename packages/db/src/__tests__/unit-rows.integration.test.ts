import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  constraintOf,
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
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

describe('a person in a unit', () => {
  const place = (orgUnitId: string, userId: string, source?: string) =>
    t.db.insert(schema.orgUnitMembers).values({ organisationId: org, orgUnitId, userId, source });

  it('can be placed there by hand and by a sync, each with its own row', async () => {
    const [unit, person] = [await seedUnit(t.db, org), await seedPerson(t.db, org)];
    await place(unit, person);
    expect(await sqlStateOf(place(unit, person, 'hr'))).toBeUndefined();
  });

  it('cannot be placed there twice by the same source', async () => {
    const [unit, person] = [await seedUnit(t.db, org), await seedPerson(t.db, org)];
    await place(unit, person, 'hr');
    expect(await sqlStateOf(place(unit, person, 'hr'))).toBe(SQLSTATE.unique);
  });
});

describe('the IT admin role', () => {
  const give = (userId: string, role: string, orgUnitId?: string, source?: string) =>
    t.db
      .insert(schema.roleAssignments)
      .values({ organisationId: org, userId, role, orgUnitId, source });

  it.each(['manual', 'hr'])(
    'cannot be held over a unit, whoever writes it (%s)',
    async (source) => {
      const [unit, person] = [await seedUnit(t.db, org), await seedPerson(t.db, org)];
      expect(await constraintOf(give(person, 'it_admin', unit, source))).toBe(
        'role_assignments_it_admin_not_over_unit',
      );
    },
  );

  it('can be held over the whole organisation', async () => {
    expect(await sqlStateOf(give(await seedPerson(t.db, org), 'it_admin'))).toBeUndefined();
  });

  it('does not stop any other role over a unit', async () => {
    const [unit, person] = [await seedUnit(t.db, org), await seedPerson(t.db, org)];
    expect(await sqlStateOf(give(person, 'manager', unit))).toBeUndefined();
  });
});
