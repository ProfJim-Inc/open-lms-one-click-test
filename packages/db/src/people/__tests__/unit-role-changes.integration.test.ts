import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { giveRoleRow, policy, seedActor, seedSignedIn } from '../../__tests__/people.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { giveUnitRoleAs, removeUnitRoleAs } from '../unit-role-changes.js';

let t: OpenTestDb;
let org: string;
let unitId: string;
const rules = policy('roles');
const MANAGER = 'manager';

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  unitId = await seedUnit(t.db, org);
});

afterAll(async () => {
  await t.close();
});

const unitRolesOf = async (userId: string) => {
  const rows = await t.db
    .select()
    .from(schema.roleAssignments)
    .where(eq(schema.roleAssignments.userId, userId));
  return rows.filter((row) => row.orgUnitId !== null).map((row) => row.role);
};

async function holding(roles: string[]): Promise<string> {
  const userId = await seedSignedIn(t.db, org);
  for (const role of roles) {
    await giveRoleRow(t.db, org, userId, role);
  }
  return userId;
}

const ABOVE = { personRefused: 'above_actor' };
const NOT_ALLOWED = { personRefused: 'not_allowed' };

// Who asks, what the person they would change holds across the organisation, and the answer.
const GIVING: [string, string[], object, string[]][] = [
  ['it_admin', ['it_admin'], { created: true }, [MANAGER]],
  ['it_admin', ['admin'], { created: true }, [MANAGER]],
  ['it_admin', [], { created: true }, [MANAGER]],
  ['admin', ['it_admin'], ABOVE, []],
  ['admin', ['it_admin', 'admin'], ABOVE, []],
  ['admin', ['admin'], { created: true }, [MANAGER]],
  ['admin', ['author'], { created: true }, [MANAGER]],
  ['admin', [], { created: true }, [MANAGER]],
  ['manager', [], NOT_ALLOWED, []],
  ['author', [], NOT_ALLOWED, []],
];

describe('giving a role over a unit, as someone', () => {
  it.each(GIVING)('%s gives it to a person holding %j', async (by, held, answer, after) => {
    const actor = await seedActor(t.db, org, by);
    const userId = await holding(held);

    const result = await giveUnitRoleAs(t.db, actor, rules, { unitId, userId, role: MANAGER });

    expect(result).toMatchObject(answer);
    expect(await unitRolesOf(userId)).toEqual(after);
  });

  it('refuses a person who holds no role at all', async () => {
    const learner = { id: await seedSignedIn(t.db, org), organisationId: org, requestId: 'r-1' };
    const userId = await holding([]);

    const result = await giveUnitRoleAs(t.db, learner, rules, { unitId, userId, role: MANAGER });

    expect(result).toEqual(NOT_ALLOWED);
  });

  it('leaves a person who is not there to the rule that says so', async () => {
    const actor = await seedActor(t.db, org, 'admin');
    const elsewhere = await seedPerson(t.db, await seedOrganisation(t.db));

    const result = await giveUnitRoleAs(t.db, actor, rules, {
      unitId,
      userId: elsewhere,
      role: MANAGER,
    });

    expect(result).toEqual({ refused: 'person_not_found' });
  });

  it('still refuses a deactivated person the actor may change', async () => {
    const actor = await seedActor(t.db, org, 'admin');
    const userId = await seedPerson(t.db, org, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });

    const result = await giveUnitRoleAs(t.db, actor, rules, { unitId, userId, role: MANAGER });

    expect(result).toEqual({ refused: 'deactivated' });
  });
});

const REMOVING: [string, string[], object, string[]][] = [
  ['it_admin', ['it_admin'], { remainingSources: [] }, []],
  ['it_admin', [], { remainingSources: [] }, []],
  ['admin', ['it_admin'], ABOVE, [MANAGER]],
  ['admin', ['admin'], { remainingSources: [] }, []],
  ['admin', [], { remainingSources: [] }, []],
  ['manager', [], NOT_ALLOWED, [MANAGER]],
  ['author', [], NOT_ALLOWED, [MANAGER]],
];

describe('removing a role over a unit, as someone', () => {
  it.each(REMOVING)('%s removes it from a person holding %j', async (by, held, answer, after) => {
    const actor = await seedActor(t.db, org, by);
    const userId = await holding(held);
    await giveRoleRow(t.db, org, userId, MANAGER, { orgUnitId: unitId });

    const result = await removeUnitRoleAs(t.db, actor, rules, { unitId, userId, role: MANAGER });

    expect(result).toEqual(answer);
    expect(await unitRolesOf(userId)).toEqual(after);
  });
});
