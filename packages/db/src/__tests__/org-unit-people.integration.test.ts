import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedPerson, seedUnit, type OpenTestDb } from './test-db.js';
import {
  listUnitMembers,
  listUnitRoleHolders,
  type MemberListOptions,
  type PersonPosition,
  type UnitPeoplePage,
} from '../org-unit-people.js';
import * as schema from '../schema.js';
import { wholeOrganisation, type UnitScope } from '../unit-scope.js';

const { orgUnits, orgUnitMembers, roleAssignments, users } = schema;

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

const unit = (organisationId: string, name: string, parentId?: string) =>
  seedUnit(t.db, organisationId, { name, parentId });

const person = (organisationId: string, displayName: string | null, email?: string) =>
  seedPerson(t.db, organisationId, email === undefined ? { displayName } : { displayName, email });

const place = (organisationId: string, orgUnitId: string, userId: string, source = 'manual') =>
  t.db.insert(orgUnitMembers).values({ organisationId, orgUnitId, userId, source });

const give = (
  organisationId: string,
  orgUnitId: string | null,
  userId: string,
  source = 'manual',
  role = 'manager',
) => t.db.insert(roleAssignments).values({ organisationId, orgUnitId, userId, role, source });

const over = (organisationId: string, ...units: string[]): UnitScope => ({ organisationId, units });

const members = (scope: UnitScope, unitId: string, options: Partial<MemberListOptions> = {}) =>
  listUnitMembers(t.db, scope, unitId, { descendants: false, limit: 100, ...options });

const namesOf = (page: UnitPeoplePage<unknown> | undefined) =>
  page?.items.map((item) => item.displayName);

/**
 * Sales          Ada, Cy
 *   Sales North  Bo, and Ada again
 *     Leeds      Di
 * Support        Eve
 */
async function seedTree() {
  const org = await seedOrganisation(t.db);
  const sales = await unit(org, 'Sales');
  const north = await unit(org, 'Sales North', sales);
  const leeds = await unit(org, 'Leeds', north);
  const support = await unit(org, 'Support');
  const ada = await person(org, 'Ada');
  const bo = await person(org, 'Bo');
  const cy = await person(org, 'Cy');
  const di = await person(org, 'Di');
  const eve = await person(org, 'Eve');
  await place(org, sales, ada);
  await place(org, sales, cy);
  await place(org, north, bo);
  await place(org, north, ada);
  await place(org, leeds, di);
  await place(org, support, eve);
  return { org, all: wholeOrganisation(org), sales, north, leeds, support, ada, bo, cy, di, eve };
}

describe('the people of a unit', () => {
  it('are the people placed in it, by name, with who they are', async () => {
    const tree = await seedTree();

    const page = await members(tree.all, tree.sales);

    expect(namesOf(page)).toEqual(['Ada', 'Cy']);
    expect(page?.next).toBeNull();
    expect(page?.items[0]).toMatchObject({
      id: tree.ada,
      displayName: 'Ada',
      status: 'invited',
      held: [{ orgUnitId: tree.sales, source: 'manual' }],
    });
    expect(page?.items[0].email).toMatch(/@example\.test$/);
    expect(new Date(page?.items[0].held[0].addedAt ?? '').getTime()).not.toBeNaN();
  });

  it('do not include the people of the units below unless asked', async () => {
    const tree = await seedTree();

    expect(namesOf(await members(tree.all, tree.north))).toEqual(['Ada', 'Bo']);
  });

  it('include the people of every unit below when asked, each person once', async () => {
    const tree = await seedTree();

    const page = await members(tree.all, tree.sales, { descendants: true });

    expect(namesOf(page)).toEqual(['Ada', 'Bo', 'Cy', 'Di']);
    expect(page?.items[0].held.map((held) => held.orgUnitId).sort()).toEqual(
      [tree.sales, tree.north].sort(),
    );
  });

  it('say every way a person is in the unit: by hand and by a sync', async () => {
    const tree = await seedTree();
    await place(tree.org, tree.sales, tree.ada, 'hr');

    const page = await members(tree.all, tree.sales);

    expect(namesOf(page)).toEqual(['Ada', 'Cy']);
    expect(page?.items[0].held.map((held) => held.source).sort()).toEqual(['hr', 'manual']);
  });

  it('do not show where else a person is placed', async () => {
    const tree = await seedTree();
    await place(tree.org, tree.support, tree.ada);

    const page = await members(tree.all, tree.sales);

    expect(page?.items[0].held).toEqual([expect.objectContaining({ orgUnitId: tree.sales })]);
  });

  it('are nothing for a unit of another organisation', async () => {
    const tree = await seedTree();
    const other = await seedOrganisation(t.db);

    expect(await members(wholeOrganisation(other), tree.sales)).toBeUndefined();
  });

  it('are nothing for an id no unit has', async () => {
    const tree = await seedTree();

    expect(await members(tree.all, crypto.randomUUID())).toBeUndefined();
  });

  it('is an empty list for a unit nobody is in', async () => {
    const org = await seedOrganisation(t.db);
    const empty = await unit(org, 'Empty');

    expect(await members(wholeOrganisation(org), empty)).toEqual({ items: [], next: null });
  });

  it('still lists a deactivated person, and says so', async () => {
    const org = await seedOrganisation(t.db);
    const sales = await unit(org, 'Sales');
    const gone = await seedPerson(t.db, org, {
      displayName: 'Gone',
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    await place(org, sales, gone);

    const page = await members(wholeOrganisation(org), sales);

    expect(page?.items).toEqual([expect.objectContaining({ id: gone, status: 'deactivated' })]);
  });
});

describe('the people of a unit, for a person who holds a unit', () => {
  it('are listed for the unit they hold and for a unit below it', async () => {
    const tree = await seedTree();
    const scope = over(tree.org, tree.sales);

    expect(namesOf(await members(scope, tree.sales))).toEqual(['Ada', 'Cy']);
    expect(namesOf(await members(scope, tree.leeds))).toEqual(['Di']);
  });

  it('are nothing for a unit beside the one they hold', async () => {
    const tree = await seedTree();

    expect(await members(over(tree.org, tree.sales), tree.support)).toBeUndefined();
  });

  it('are nothing for the unit above the one they hold, with or without the units below', async () => {
    const tree = await seedTree();
    const scope = over(tree.org, tree.north);

    expect(await members(scope, tree.sales)).toBeUndefined();
    expect(await members(scope, tree.sales, { descendants: true })).toBeUndefined();
  });

  it('are nothing once the unit is moved out of the unit they hold', async () => {
    const tree = await seedTree();
    const scope = over(tree.org, tree.sales);
    await t.db.update(orgUnits).set({ parentId: tree.support }).where(eq(orgUnits.id, tree.north));

    expect(await members(scope, tree.north)).toBeUndefined();
    expect(namesOf(await members(scope, tree.sales, { descendants: true }))).toEqual(['Ada', 'Cy']);
  });

  it('are listed once the unit is moved into the unit they hold', async () => {
    const tree = await seedTree();
    const scope = over(tree.org, tree.sales);
    await t.db.update(orgUnits).set({ parentId: tree.leeds }).where(eq(orgUnits.id, tree.support));

    expect(namesOf(await members(scope, tree.support))).toEqual(['Eve']);
  });

  it('are nothing with a scope of no units', async () => {
    const tree = await seedTree();

    expect(await members(over(tree.org), tree.sales)).toBeUndefined();
  });
});

describe('the people of a unit, page by page', () => {
  async function pages(scope: UnitScope, unitId: string, options: Partial<MemberListOptions>) {
    const seen: (string | null)[] = [];
    let after: PersonPosition | undefined;
    for (let turn = 0; turn < 20; turn += 1) {
      const page = await members(scope, unitId, { ...options, after });
      seen.push(...(namesOf(page) ?? []));
      if (!page?.next) {
        return seen;
      }
      after = page.next;
    }
    throw new Error('the pages never end');
  }

  it('stops at the page size and says where the next page starts', async () => {
    const tree = await seedTree();

    const page = await members(tree.all, tree.sales, { descendants: true, limit: 2 });

    expect(namesOf(page)).toEqual(['Ada', 'Bo']);
    expect(page?.next).toEqual({ name: 'Bo', id: tree.bo });
  });

  it('has no next page when the last person fits exactly', async () => {
    const tree = await seedTree();

    expect((await members(tree.all, tree.sales, { limit: 2 }))?.next).toBeNull();
  });

  it('goes through everyone once, people without a name last', async () => {
    const org = await seedOrganisation(t.db);
    const sales = await unit(org, 'Sales');
    for (const name of ['Bo', null, 'Ada', null, 'Ada', null]) {
      await place(org, sales, await person(org, name));
    }

    for (const limit of [1, 2, 4]) {
      expect(await pages(wholeOrganisation(org), sales, { limit })).toEqual([
        'Ada',
        'Ada',
        'Bo',
        null,
        null,
        null,
      ]);
    }
  });

  it('gives a person placed twice once across the pages', async () => {
    const tree = await seedTree();
    await place(tree.org, tree.leeds, tree.ada, 'hr');

    expect(await pages(tree.all, tree.sales, { descendants: true, limit: 1 })).toEqual([
      'Ada',
      'Bo',
      'Cy',
      'Di',
    ]);
  });

  it('stays inside the unit whatever the cursor says', async () => {
    const tree = await seedTree();

    const page = await members(tree.all, tree.sales, { after: { name: '', id: tree.eve } });

    expect(namesOf(page)).toEqual(['Ada', 'Cy']);
  });

  it('stays inside what the caller holds whatever the cursor says', async () => {
    const tree = await seedTree();
    const scope = over(tree.org, tree.north);

    const page = await members(scope, tree.north, {
      descendants: true,
      after: { name: '', id: tree.cy },
    });

    expect(namesOf(page)).toEqual(['Ada', 'Bo', 'Di']);
  });
});

describe('the people of a unit, after a person renamed between two pages', () => {
  const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
  const rename = (id: string, displayName: string) =>
    t.db.update(users).set({ displayName }).where(eq(users.id, id));

  it('goes on after the name the page ended with, so nobody is skipped', async () => {
    const tree = await seedTree();
    const first = await members(tree.all, tree.sales, { descendants: true, limit: 1 });
    await rename(tree.ada, 'Zoe');

    const rest = await members(tree.all, tree.sales, {
      descendants: true,
      after: first?.next ?? undefined,
    });

    expect(namesOf(first)).toEqual(['Ada']);
    expect(namesOf(rest)).toEqual(['Bo', 'Cy', 'Di', 'Zoe']);
  });

  it('goes on after the whole name when only its beginning came back and nobody renamed them', async () => {
    const tree = await seedTree();
    const long = `B${'o'.repeat(3000)}`;
    await rename(tree.bo, long);

    const page = await members(tree.all, tree.sales, {
      descendants: true,
      after: { name: long.slice(0, 10), id: tree.bo, whole: sha256(long) },
    });

    expect(namesOf(page)).toEqual(['Cy', 'Di']);
  });

  it('goes on after the beginning once they were renamed, so nobody is skipped', async () => {
    const tree = await seedTree();
    const long = `B${'o'.repeat(3000)}`;
    await rename(tree.bo, 'Zed');

    const page = await members(tree.all, tree.sales, {
      descendants: true,
      after: { name: long.slice(0, 10), id: tree.bo, whole: sha256(long) },
    });

    expect(namesOf(page)).toEqual(['Cy', 'Di', 'Zed']);
  });

  it('does not take the whole name from a person of another organisation', async () => {
    const tree = await seedTree();
    const theirs = await person(await seedOrganisation(t.db), 'Cyril');

    const page = await members(tree.all, tree.sales, {
      descendants: true,
      after: { name: 'C', id: theirs, whole: sha256('Cyril') },
    });

    expect(namesOf(page)).toEqual(['Cy', 'Di']);
  });
});

describe('searching the people of a unit', () => {
  it('finds a part of the name, whatever the case', async () => {
    const tree = await seedTree();

    const page = await members(tree.all, tree.sales, { descendants: true, search: 'D' });

    expect(namesOf(page)).toEqual(['Ada', 'Di']);
  });

  it('finds a part of the email', async () => {
    const org = await seedOrganisation(t.db);
    const sales = await unit(org, 'Sales');
    await place(org, sales, await person(org, 'Ada', 'lovelace@example.test'));
    await place(org, sales, await person(org, null, 'nameless@example.test'));
    await place(org, sales, await person(org, 'Bo', 'bo@example.test'));

    const scope = wholeOrganisation(org);
    expect(namesOf(await members(scope, sales, { search: 'LOVE' }))).toEqual(['Ada']);
    expect(namesOf(await members(scope, sales, { search: 'nameless' }))).toEqual([null]);
  });

  it('matches % and _ as themselves', async () => {
    const org = await seedOrganisation(t.db);
    const sales = await unit(org, 'Sales');
    await place(org, sales, await person(org, '100% Ada', 'ada@example.test'));
    await place(org, sales, await person(org, 'Bo', 'bo@example.test'));

    const scope = wholeOrganisation(org);
    expect(namesOf(await members(scope, sales, { search: '%' }))).toEqual(['100% Ada']);
    expect(namesOf(await members(scope, sales, { search: '_' }))).toEqual([]);
  });

  it('never finds a person who is not in the unit', async () => {
    const tree = await seedTree();

    expect(namesOf(await members(tree.all, tree.sales, { search: 'Eve' }))).toEqual([]);
  });
});

describe('the people who hold a role over a unit', () => {
  const holders = (scope: UnitScope, unitId: string, limit = 100, after?: PersonPosition) =>
    listUnitRoleHolders(t.db, scope, unitId, { limit, after });

  it('are listed by name with each role, who gave it and when', async () => {
    const tree = await seedTree();
    await give(tree.org, tree.sales, tree.bo);
    await give(tree.org, tree.sales, tree.ada);
    await give(tree.org, tree.sales, tree.ada, 'idp:managers');

    const page = await holders(tree.all, tree.sales);

    expect(namesOf(page)).toEqual(['Ada', 'Bo']);
    expect(page?.items[0].held).toEqual([
      expect.objectContaining({ role: 'manager', source: 'idp:managers' }),
      expect.objectContaining({ role: 'manager', source: 'manual' }),
    ]);
    expect(new Date(page?.items[0].held[0].givenAt ?? '').getTime()).not.toBeNaN();
  });

  it('are only those who hold it over exactly this unit', async () => {
    const tree = await seedTree();
    await give(tree.org, tree.sales, tree.ada);
    await give(tree.org, tree.north, tree.bo);
    await give(tree.org, null, tree.cy, 'manual', 'org_admin');

    expect(namesOf(await holders(tree.all, tree.north))).toEqual(['Bo']);
    expect(namesOf(await holders(tree.all, tree.leeds))).toEqual([]);
  });

  it('are nothing for a unit of another organisation', async () => {
    const tree = await seedTree();
    await give(tree.org, tree.sales, tree.ada);
    const other = await seedOrganisation(t.db);

    expect(await holders(wholeOrganisation(other), tree.sales)).toBeUndefined();
  });

  it('are nothing for a unit outside the scope', async () => {
    const tree = await seedTree();
    await give(tree.org, tree.support, tree.eve);

    expect(await holders(over(tree.org, tree.sales), tree.support)).toBeUndefined();
  });

  it('come page by page, each person once', async () => {
    const tree = await seedTree();
    await give(tree.org, tree.sales, tree.ada);
    await give(tree.org, tree.sales, tree.ada, 'idp:managers');
    await give(tree.org, tree.sales, tree.bo);
    await give(tree.org, tree.sales, tree.cy);

    const first = await holders(tree.all, tree.sales, 2);
    const second = await holders(tree.all, tree.sales, 2, first?.next ?? undefined);

    expect(namesOf(first)).toEqual(['Ada', 'Bo']);
    expect(first?.next).toEqual({ name: 'Bo', id: tree.bo });
    expect(namesOf(second)).toEqual(['Cy']);
    expect(second?.next).toBeNull();
  });
});
