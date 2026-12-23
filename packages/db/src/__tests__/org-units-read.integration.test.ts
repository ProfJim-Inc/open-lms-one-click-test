import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedPerson, seedUnit, type OpenTestDb } from './test-db.js';
import { findUnit, listUnits, type UnitPage } from '../org-units-read.js';
import * as schema from '../schema.js';
import { wholeOrganisation, type UnitScope } from '../unit-scope.js';

const { orgUnits } = schema;

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

const named = (organisationId: string, name: string, parentId?: string) =>
  seedUnit(t.db, organisationId, { name, parentId });

const over = (organisationId: string, ...units: string[]): UnitScope => ({ organisationId, units });

const namesOf = (page: UnitPage | undefined) => page?.items.map((unit) => unit.name);

const list = (scope: UnitScope, options: Partial<Parameters<typeof listUnits>[2]> = {}) =>
  listUnits(t.db, scope, { limit: 100, ...options });

/**
 * Head office
 *   Sales          (division)
 *     Sales North
 *       Leeds
 *     Sales South
 *   Support
 */
async function seedTree() {
  const org = await seedOrganisation(t.db);
  const head = await named(org, 'Head office');
  const sales = await seedUnit(t.db, org, { name: 'Sales', parentId: head, kind: 'division' });
  const north = await named(org, 'Sales North', sales);
  const leeds = await named(org, 'Leeds', north);
  const south = await named(org, 'Sales South', sales);
  const support = await named(org, 'Support', head);
  return { org, all: wholeOrganisation(org), head, sales, north, leeds, south, support };
}

describe('one unit', () => {
  it('comes with the units above it from the top down, and its counts', async () => {
    const tree = await seedTree();
    const person = await seedPerson(t.db, tree.org);
    await t.db
      .insert(schema.orgUnitMembers)
      .values({ organisationId: tree.org, orgUnitId: tree.north, userId: person });

    const unit = await findUnit(t.db, tree.all, tree.north);

    expect(unit).toMatchObject({
      id: tree.north,
      parentId: tree.sales,
      kind: 'team',
      name: 'Sales North',
      source: 'manual',
      path: [
        { id: tree.head, name: 'Head office' },
        { id: tree.sales, name: 'Sales' },
      ],
      childCount: 1,
      memberCount: 1,
    });
  });

  it('counts a person placed by hand and by a sync once', async () => {
    const tree = await seedTree();
    const person = await seedPerson(t.db, tree.org);
    const row = { organisationId: tree.org, orgUnitId: tree.leeds, userId: person };
    await t.db.insert(schema.orgUnitMembers).values([row, { ...row, source: 'hr' }]);

    expect((await findUnit(t.db, tree.all, tree.leeds))?.memberCount).toBe(1);
  });

  it('is not found from another organisation', async () => {
    const tree = await seedTree();
    const elsewhere = wholeOrganisation(await seedOrganisation(t.db));
    expect(await findUnit(t.db, elsewhere, tree.sales)).toBeUndefined();
  });

  it('is not found when no unit has the id', async () => {
    const tree = await seedTree();
    expect(await findUnit(t.db, tree.all, crypto.randomUUID())).toBeUndefined();
  });
});

describe('one unit, for a person who holds a unit', () => {
  it('is found when it is the unit they hold', async () => {
    const tree = await seedTree();
    expect(await findUnit(t.db, over(tree.org, tree.sales), tree.sales)).toMatchObject({
      id: tree.sales,
    });
  });

  it('is found anywhere below the unit they hold', async () => {
    const tree = await seedTree();
    expect(await findUnit(t.db, over(tree.org, tree.sales), tree.leeds)).toMatchObject({
      id: tree.leeds,
    });
  });

  it.each(['head', 'support'] as const)(
    'is not found for %s, outside what they hold',
    async (key) => {
      const tree = await seedTree();
      expect(await findUnit(t.db, over(tree.org, tree.sales), tree[key])).toBeUndefined();
    },
  );

  it('lists above it only the units they hold, and still says what its parent is', async () => {
    const tree = await seedTree();

    const top = await findUnit(t.db, over(tree.org, tree.sales), tree.sales);
    const deep = await findUnit(t.db, over(tree.org, tree.sales), tree.leeds);

    expect(top).toMatchObject({ path: [], parentId: tree.head });
    expect(deep?.path.map((step) => step.name)).toEqual(['Sales', 'Sales North']);
  });

  it('is not found once it is moved out of the unit they hold', async () => {
    const tree = await seedTree();
    const scope = over(tree.org, tree.sales);

    await t.db.update(orgUnits).set({ parentId: tree.support }).where(eq(orgUnits.id, tree.north));

    expect(await findUnit(t.db, scope, tree.north)).toBeUndefined();
    expect(await findUnit(t.db, scope, tree.leeds)).toBeUndefined();
  });

  it('is found once it is moved into the unit they hold', async () => {
    const tree = await seedTree();

    await t.db.update(orgUnits).set({ parentId: tree.south }).where(eq(orgUnits.id, tree.support));

    expect(await findUnit(t.db, over(tree.org, tree.sales), tree.support)).toBeDefined();
  });

  it('is never found with a scope of no units', async () => {
    const tree = await seedTree();
    expect(await findUnit(t.db, over(tree.org), tree.sales)).toBeUndefined();
  });

  it('is not found with a unit of another organisation in the scope', async () => {
    const [mine, theirs] = [await seedTree(), await seedTree()];
    expect(await findUnit(t.db, over(mine.org, theirs.sales), theirs.leeds)).toBeUndefined();
  });
});

describe('the list of units', () => {
  it('starts at the top of the organisation', async () => {
    const tree = await seedTree();
    await named(tree.org, 'Another top');
    expect(namesOf(await list(tree.all))).toEqual(['Another top', 'Head office']);
  });

  it('gives the units directly under a parent, by name', async () => {
    const tree = await seedTree();
    expect(namesOf(await list(tree.all, { parentId: tree.sales }))).toEqual([
      'Sales North',
      'Sales South',
    ]);
  });

  it('orders the units under a parent by name whatever the case', async () => {
    const tree = await seedTree();
    for (const name of ['qa-b', 'QA-a', 'alpha', 'Beta']) {
      await named(tree.org, name, tree.support);
    }
    expect(namesOf(await list(tree.all, { parentId: tree.support }))).toEqual([
      'alpha',
      'Beta',
      'QA-a',
      'qa-b',
    ]);
  });

  it('gives each unit its counts, so a tree can be drawn without loading all of it', async () => {
    const tree = await seedTree();
    const page = await list(tree.all, { parentId: tree.head });
    expect(page?.items.map((unit) => [unit.name, unit.childCount])).toEqual([
      ['Sales', 2],
      ['Support', 0],
    ]);
  });

  it('is nothing for a parent in another organisation', async () => {
    const [mine, theirs] = [await seedTree(), await seedTree()];
    expect(await list(mine.all, { parentId: theirs.sales })).toBeUndefined();
  });

  it('never holds a unit of another organisation', async () => {
    const [mine] = [await seedTree(), await seedTree()];
    const page = await list(mine.all, { search: 'Sales' });
    expect(namesOf(page)).toEqual(['Sales', 'Sales North', 'Sales South']);
  });
});

describe('the list of units, page by page', () => {
  async function seedMany() {
    const org = await seedOrganisation(t.db);
    const parent = await named(org, 'Parent');
    for (const name of ['d', 'b', 'a', 'c', 'e']) {
      await named(org, name, parent);
    }
    return { all: wholeOrganisation(org), parent };
  }

  it('stops at the page size and says where the next page starts', async () => {
    const { all, parent } = await seedMany();

    const page = await list(all, { parentId: parent, limit: 2 });

    expect(namesOf(page)).toEqual(['a', 'b']);
    expect(page?.next).toEqual({ name: 'b', id: page?.items[1].id });
  });

  it('continues after the cursor without repeating or skipping', async () => {
    const { all, parent } = await seedMany();
    const first = await list(all, { parentId: parent, limit: 2 });

    const second = await list(all, { parentId: parent, limit: 2, after: first?.next ?? undefined });
    const third = await list(all, { parentId: parent, limit: 2, after: second?.next ?? undefined });

    expect(namesOf(second)).toEqual(['c', 'd']);
    expect(namesOf(third)).toEqual(['e']);
  });

  it('pages in the same order when names differ by case, without repeating or skipping', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await named(org, 'Parent');
    for (const name of ['delta', 'Bravo', 'alpha', 'Charlie', 'echo']) {
      await named(org, name, parent);
    }
    const all = wholeOrganisation(org);
    const seen: (string | undefined)[] = [];
    let after: UnitPage['next'] = null;

    do {
      const page = await list(all, { parentId: parent, limit: 2, after: after ?? undefined });
      seen.push(...(namesOf(page) ?? []));
      after = page?.next ?? null;
    } while (after);

    expect(seen).toEqual(['alpha', 'Bravo', 'Charlie', 'delta', 'echo']);
  });

  it('has no next page when the last row fits exactly', async () => {
    const { all, parent } = await seedMany();
    expect((await list(all, { parentId: parent, limit: 5 }))?.next).toBeNull();
  });

  it('pages through units a sync gave the same name', async () => {
    const org = await seedOrganisation(t.db);
    const parent = await named(org, 'Parent');
    for (let n = 0; n < 5; n += 1) {
      await seedUnit(t.db, org, { name: 'Twin', parentId: parent, source: 'hr', sourceId: `${n}` });
    }
    const all = wholeOrganisation(org);
    const seen: string[] = [];
    let after: UnitPage['next'] = null;

    do {
      const page = await list(all, { parentId: parent, limit: 2, after: after ?? undefined });
      seen.push(...(page?.items.map((unit) => unit.id) ?? []));
      after = page?.next ?? null;
    } while (after);

    expect(new Set(seen).size).toBe(5);
    expect(seen).toHaveLength(5);
  });

  it('stays inside the organisation whatever the cursor says', async () => {
    const [mine, theirs] = [await seedTree(), await seedTree()];

    const page = await list(mine.all, { search: 'Sales', after: { name: 'A', id: theirs.sales } });

    const ids = page?.items.map((unit) => unit.id) ?? [];
    expect(ids.sort()).toEqual([mine.sales, mine.north, mine.south].sort());
  });
});

describe('searching units by name', () => {
  it('finds a part of the name anywhere in the tree, whatever the case', async () => {
    const tree = await seedTree();
    expect(namesOf(await list(tree.all, { search: 'sALES' }))).toEqual([
      'Sales',
      'Sales North',
      'Sales South',
    ]);
  });

  it('says where each unit it finds sits', async () => {
    const tree = await seedTree();
    const page = await list(tree.all, { search: 'Leeds' });
    expect(page?.items[0].path.map((step) => step.name)).toEqual([
      'Head office',
      'Sales',
      'Sales North',
    ]);
  });

  it('looks only below the parent when one is given', async () => {
    const tree = await seedTree();
    expect(namesOf(await list(tree.all, { search: 'Sales', parentId: tree.sales }))).toEqual([
      'Sales North',
      'Sales South',
    ]);
  });

  it.each([
    ['%', ['100% remote']],
    ['_', ['under_score']],
    ['\\', ['back\\slash']],
  ])('takes %s as that character, not as a wildcard', async (text, found) => {
    const org = await seedOrganisation(t.db);
    for (const name of ['100% remote', 'under_score', 'back\\slash', 'plain']) {
      await named(org, name);
    }
    expect(namesOf(await list(wholeOrganisation(org), { search: text }))).toEqual(found);
  });
});

describe('the list of units, for a person who holds units', () => {
  it('starts at the units they hold', async () => {
    const tree = await seedTree();
    expect(namesOf(await list(over(tree.org, tree.sales, tree.support)))).toEqual([
      'Sales',
      'Support',
    ]);
  });

  it('leaves out a unit they hold that sits inside another one they hold', async () => {
    const tree = await seedTree();
    expect(namesOf(await list(over(tree.org, tree.sales, tree.leeds)))).toEqual(['Sales']);
  });

  it('gives the units under a parent they hold', async () => {
    const tree = await seedTree();
    expect(namesOf(await list(over(tree.org, tree.sales), { parentId: tree.north }))).toEqual([
      'Leeds',
    ]);
  });

  it.each(['head', 'support'] as const)(
    'is nothing under %s, outside what they hold',
    async (key) => {
      const tree = await seedTree();
      expect(await list(over(tree.org, tree.sales), { parentId: tree[key] })).toBeUndefined();
    },
  );

  it('finds by name only inside what they hold', async () => {
    const tree = await seedTree();
    await named(tree.org, 'Sales archive', tree.support);
    expect(namesOf(await list(over(tree.org, tree.north), { search: 'sales' }))).toEqual([
      'Sales North',
    ]);
  });

  it('stays inside what they hold whatever the cursor says', async () => {
    const tree = await seedTree();
    const page = await list(over(tree.org, tree.north), {
      search: 'e',
      after: { name: '', id: tree.head },
    });
    expect(namesOf(page)).toEqual(['Leeds', 'Sales North']);
  });

  it('is empty with a scope of no units', async () => {
    const tree = await seedTree();
    expect(namesOf(await list(over(tree.org)))).toEqual([]);
    expect(namesOf(await list(over(tree.org), { search: 'Sales' }))).toEqual([]);
  });
});
