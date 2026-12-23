import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, OrgUnit, OrgUnitList } from '@open-lms/contracts';
import { seedOrganisation, seedUnit } from '@open-lms/db/testing';
import {
  namesIn,
  openWorld,
  place,
  seedTree,
  type Caller,
  type Tree,
  type World,
} from '../../__tests__/org-tree-world.js';
import { encodeCursor } from '../../http/cursor.js';

let w: World;
let tree: Tree;
let admin: Caller;

beforeAll(async () => {
  w = await openWorld();
  tree = await seedTree(w.db);
  admin = await w.signedIn(tree.org, 'admin');
});

afterAll(async () => {
  await w.close();
});

const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;

describe('GET /org-units', () => {
  it('lists the top of the tree with counts, in the declared shape', async () => {
    const res = await w.as(admin).get('/org-units');

    expect(res.status).toBe(200);
    expect(OrgUnitList.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({
      items: [{ id: tree.head, name: 'Head office', parentId: null, path: [], childCount: 2 }],
      nextCursor: null,
    });
  });

  it('lists the units directly under a parent, by name', async () => {
    const res = await w.as(admin).get(`/org-units?parentId=${tree.sales}`);

    expect(namesIn(res.body)).toEqual(['Sales North', 'Sales South']);
  });

  it('lists the units under a parent by name whatever the case', async () => {
    const org = await seedOrganisation(w.db);
    const theirAdmin = await w.signedIn(org, 'admin');
    const parent = await seedUnit(w.db, org, { name: 'Parent' });
    for (const name of ['qa-b', 'QA-a', 'alpha', 'Beta']) {
      await seedUnit(w.db, org, { name, parentId: parent });
    }

    const res = await w.as(theirAdmin).get(`/org-units?parentId=${parent}`);

    expect(namesIn(res.body)).toEqual(['alpha', 'Beta', 'QA-a', 'qa-b']);
  });

  it('answers 404 for a parent that does not exist', async () => {
    const res = await w.as(admin).get(`/org-units?parentId=${crypto.randomUUID()}`);

    expect(res.status).toBe(404);
    expect(codeOf(res.body)).toBe('not_found');
  });

  it('searches by a part of the name, anywhere in the tree, and says where each unit sits', async () => {
    const res = await w.as(admin).get('/org-units?q=sales n');

    expect(namesIn(res.body)).toEqual(['Sales North']);
    expect(res.body.items[0].path).toEqual([
      { id: tree.head, name: 'Head office' },
      { id: tree.sales, name: 'Sales' },
    ]);
  });

  it('searches only inside a parent when one is given', async () => {
    const res = await w.as(admin).get(`/org-units?q=s&parentId=${tree.north}`);

    expect(namesIn(res.body)).toEqual(['Leeds']);
  });

  it('pages by name: the cursor of one page starts the next', async () => {
    const first = await w.as(admin).get('/org-units?q=s&limit=2');
    const second = await w.as(admin).get(`/org-units?q=s&limit=2&cursor=${first.body.nextCursor}`);
    const third = await w.as(admin).get(`/org-units?q=s&limit=2&cursor=${second.body.nextCursor}`);

    expect(namesIn(first.body)).toEqual(['Leeds', 'Sales']);
    expect(namesIn(second.body)).toEqual(['Sales North', 'Sales South']);
    expect(namesIn(third.body)).toEqual(['Support']);
    expect(third.body.nextCursor).toBeNull();
  });

  it('never lists a unit of another organisation, with or without a search', async () => {
    const other = await seedOrganisation(w.db);
    await seedUnit(w.db, other, { name: 'Sales elsewhere' });

    const top = await w.as(admin).get('/org-units?limit=100');
    const found = await w.as(admin).get('/org-units?q=sales&limit=100');

    expect(namesIn(top.body)).toEqual(['Head office']);
    expect(namesIn(found.body)).not.toContain('Sales elsewhere');
  });

  it('stays inside the organisation whatever the cursor says', async () => {
    const other = await seedOrganisation(w.db);
    const theirs = await seedUnit(w.db, other, { name: 'Aardvark' });
    const forged = encodeCursor({ name: '', id: theirs });

    const res = await w.as(admin).get(`/org-units?q=s&cursor=${forged}&limit=100`);

    expect(res.status).toBe(200);
    expect(namesIn(res.body)).toEqual(['Leeds', 'Sales', 'Sales North', 'Sales South', 'Support']);
  });

  it.each([
    ['a page size of 0', 'limit=0'],
    ['a page size over 100', 'limit=101'],
    ['a page size that is not a number', 'limit=many'],
    ['a parent id that is not an id', 'parentId=1'],
    ['search text over 100 characters', `q=${'a'.repeat(101)}`],
    ['empty search text', 'q='],
    ['search text with a NUL', 'q=a%00b'],
    ['a cursor that is not one', 'cursor=abc'],
    ['a cursor over 4096 characters', `cursor=${'a'.repeat(4097)}`],
    ['a cursor with an id that is not an id', `cursor=${encodeCursor({ name: 'a', id: '1' })}`],
    ['a cursor with a NUL', `cursor=${encodeCursor({ name: 'a\u0000', id: crypto.randomUUID() })}`],
    [
      'a cursor with more than the sort key',
      `cursor=${encodeCursor({ name: 'a', id: crypto.randomUUID(), organisationId: 'x' })}`,
    ],
    ['a query field it does not know', 'organisationId=1'],
  ])('answers 400 for %s', async (_case, query) => {
    const res = await w.as(admin).get(`/org-units?${query}`);

    expect(res.status).toBe(400);
    expect(codeOf(res.body)).toBe('validation_failed');
  });

  it('takes a page size of 100', async () => {
    expect((await w.as(admin).get('/org-units?limit=100')).status).toBe(200);
  });

  it('asks to sign in without a token', async () => {
    const { default: request } = await import('supertest');

    expect((await request(w.app).get('/org-units')).status).toBe(401);
  });

  it('refuses a person who may not see people anywhere', async () => {
    const author = await w.signedIn(tree.org, 'author');

    const res = await w.as(author).get('/org-units');

    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
  });
});

describe('GET /org-units/:id', () => {
  it('answers the unit with the units above it and its counts', async () => {
    const person = await w.signedIn(tree.org);
    await place(w.db, tree.org, tree.leeds, person.id);

    const res = await w.as(admin).get(`/org-units/${tree.leeds}`);

    expect(res.status).toBe(200);
    expect(OrgUnit.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({
      id: tree.leeds,
      parentId: tree.north,
      kind: 'team',
      name: 'Leeds',
      source: 'manual',
      path: [
        { id: tree.head, name: 'Head office' },
        { id: tree.sales, name: 'Sales' },
        { id: tree.north, name: 'Sales North' },
      ],
      childCount: 0,
      memberCount: 1,
    });
    expect(new Date(res.body.createdAt as string).toISOString()).toBe(res.body.createdAt);
  });

  it('answers 404 for an id no unit has', async () => {
    const res = await w.as(admin).get(`/org-units/${crypto.randomUUID()}`);

    expect(res.status).toBe(404);
    expect(codeOf(res.body)).toBe('not_found');
  });

  it('answers 404 for a unit of another organisation', async () => {
    const theirs = await seedUnit(w.db, await seedOrganisation(w.db));

    expect((await w.as(admin).get(`/org-units/${theirs}`)).status).toBe(404);
  });

  it('answers 400 for an id that is not an id', async () => {
    expect((await w.as(admin).get('/org-units/1')).status).toBe(400);
  });
});

describe('the tree, for a person who holds a role over one unit', () => {
  let manager: Caller;

  beforeAll(async () => {
    manager = await w.signedIn(tree.org);
    await w.giveOver(tree.org, manager.id, tree.sales);
  });

  it('starts at the unit they hold', async () => {
    const res = await w.as(manager).get('/org-units');

    expect(res.status).toBe(200);
    expect(namesIn(res.body)).toEqual(['Sales']);
  });

  it('shows the unit they hold and the units below it', async () => {
    expect((await w.as(manager).get(`/org-units/${tree.sales}`)).status).toBe(200);
    expect((await w.as(manager).get(`/org-units/${tree.leeds}`)).status).toBe(200);
    expect(namesIn((await w.as(manager).get(`/org-units?parentId=${tree.sales}`)).body)).toEqual([
      'Sales North',
      'Sales South',
    ]);
  });

  it('names above a unit only the units they hold, and still says what its parent is', async () => {
    const res = await w.as(manager).get(`/org-units/${tree.north}`);

    expect(res.body.path).toEqual([{ id: tree.sales, name: 'Sales' }]);
    expect((await w.as(manager).get(`/org-units/${tree.sales}`)).body).toMatchObject({
      parentId: tree.head,
      path: [],
    });
  });

  it('answers 404 for the unit beside it and the unit above it', async () => {
    for (const unit of [tree.support, tree.head]) {
      const res = await w.as(manager).get(`/org-units/${unit}`);

      expect(res.status).toBe(404);
      expect(codeOf(res.body)).toBe('not_found');
    }
  });

  it('answers 404 for the units under a parent they do not hold', async () => {
    expect((await w.as(manager).get(`/org-units?parentId=${tree.head}`)).status).toBe(404);
  });

  it('finds by name only inside what they hold', async () => {
    const res = await w.as(manager).get('/org-units?q=s&limit=100');

    expect(namesIn(res.body)).toEqual(['Leeds', 'Sales', 'Sales North', 'Sales South']);
  });

  it('stays inside what they hold whatever the cursor says', async () => {
    const forged = encodeCursor({ name: '', id: tree.support });

    const res = await w.as(manager).get(`/org-units?q=s&limit=100&cursor=${forged}`);

    expect(namesIn(res.body)).not.toContain('Support');
  });
});
