import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedPerson, seedUnit, type OpenTestDb } from './test-db.js';
import * as schema from '../schema.js';
import { findPersonBySubject } from '../sign-in.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const subject = (): string => `sub-${crypto.randomUUID()}`;

const give = (userId: string, role: string, orgUnitId?: string, source = 'manual') =>
  t.db
    .insert(schema.roleAssignments)
    .values({ organisationId: org, userId, role, orgUnitId, source });

describe('findPersonBySubject, for roles held over a unit', () => {
  it('returns each with its unit, apart from the organisation-wide roles', async () => {
    const externalId = subject();
    const id = await seedPerson(t.db, org, { externalId });
    const unit = await seedUnit(t.db, org);
    await give(id, 'author');
    await give(id, 'manager', unit);

    const person = await findPersonBySubject(t.db, externalId);

    expect(person?.roles).toEqual(['author']);
    expect(person?.unitRoles).toEqual([{ role: 'manager', orgUnitId: unit }]);
  });

  it('returns the same role over two units as two entries', async () => {
    const externalId = subject();
    const id = await seedPerson(t.db, org, { externalId });
    const units = [await seedUnit(t.db, org), await seedUnit(t.db, org)];
    await give(id, 'manager', units[0]);
    await give(id, 'manager', units[1]);

    const person = await findPersonBySubject(t.db, externalId);

    expect(person?.unitRoles?.map((held) => held.orgUnitId).sort()).toEqual([...units].sort());
  });

  it('returns a role two sources gave over one unit once', async () => {
    const externalId = subject();
    const id = await seedPerson(t.db, org, { externalId });
    const unit = await seedUnit(t.db, org);
    await give(id, 'manager', unit);
    await give(id, 'manager', unit, 'hr');

    const person = await findPersonBySubject(t.db, externalId);

    expect(person?.unitRoles).toEqual([{ role: 'manager', orgUnitId: unit }]);
  });

  it('has no such field for a person who holds none', async () => {
    const externalId = subject();
    await give(await seedPerson(t.db, org, { externalId }), 'admin');

    const person = await findPersonBySubject(t.db, externalId);

    expect(person).not.toHaveProperty('unitRoles');
  });

  it('does not mix in the unit roles of someone else', async () => {
    const [mine, theirs] = [subject(), subject()];
    await seedPerson(t.db, org, { externalId: mine });
    await give(
      await seedPerson(t.db, org, { externalId: theirs }),
      'manager',
      await seedUnit(t.db, org),
    );

    expect(await findPersonBySubject(t.db, mine)).not.toHaveProperty('unitRoles');
  });

  it('drops a unit role when its unit is deleted', async () => {
    const externalId = subject();
    const id = await seedPerson(t.db, org, { externalId });
    const unit = await seedUnit(t.db, org);
    await give(id, 'manager', unit);

    await t.db.delete(schema.orgUnits).where(eq(schema.orgUnits.id, unit));

    expect(await findPersonBySubject(t.db, externalId)).not.toHaveProperty('unitRoles');
  });
});
