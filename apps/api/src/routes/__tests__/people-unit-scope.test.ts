import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, PeoplePage, Person } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedOrganisation, seedPerson, seedUnit } from '@open-lms/db/testing';
import { eq } from 'drizzle-orm';
import {
  openWorld,
  place,
  seedTree,
  type Caller,
  type Tree,
  type World,
} from '../../__tests__/org-tree-world.js';

let w: World;
let tree: Tree;
/** Holds manager over Sales, which has Sales North, Leeds and Sales South below it. */
let manager: Caller;
const ids: Record<string, string> = {};

async function seedNamed(displayName: string, ...unitIds: string[]) {
  const email = `${displayName.toLowerCase()}@example.test`;
  ids[displayName] = await seedPerson(w.db, tree.org, { displayName, email, status: 'active' });
  for (const unitId of unitIds) {
    await place(w.db, tree.org, unitId, ids[displayName]);
  }
}

beforeAll(async () => {
  w = await openWorld();
  tree = await seedTree(w.db);
  manager = await w.signedIn(tree.org);
  await w.giveOver(tree.org, manager.id, tree.sales);
  await seedNamed('Ada', tree.sales);
  await seedNamed('Bo', tree.leeds);
  await seedNamed('Cy', tree.south, tree.north);
  await seedNamed('Di', tree.head);
  await seedNamed('Eve', tree.support);
  await seedNamed('Flo');
});

afterAll(async () => {
  await w.close();
});

const get = (path: string, query: Record<string, string> = {}, caller = manager) =>
  w.as(caller).get(path).query(query);
const namesOf = (body: unknown) => PeoplePage.parse(body).items.map((item) => item.displayName);

describe('GET /people for someone who holds manager over a unit', () => {
  it('lists the people in the unit and in every unit below it, each once', async () => {
    const res = await get('/people');

    expect(res.status).toBe(200);
    expect(namesOf(res.body)).toEqual(['Ada', 'Bo', 'Cy']);
  });

  it('lists a person placed in one unit by hand and by a sync once', async () => {
    const both = { organisationId: tree.org, orgUnitId: tree.sales, userId: ids.Ada };
    await w.db.insert(schema.orgUnitMembers).values({ ...both, source: 'hr' });

    expect(namesOf((await get('/people')).body)).toEqual(['Ada', 'Bo', 'Cy']);
  });

  it('walks only those people page by page, and says when there are no more', async () => {
    const seen: (string | null)[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const query: Record<string, string> = cursor ? { limit: '1', cursor } : { limit: '1' };
      const { body } = await get('/people', query);
      seen.push(...namesOf(body));
      expect(seen.length).toBeLessThanOrEqual(3);
      cursor = PeoplePage.parse(body).nextCursor;
    }

    expect(seen).toEqual(['Ada', 'Bo', 'Cy']);
  });

  it.each([
    ['a name', { q: 'eve' }],
    ['an email', { q: 'flo@example.test' }],
    ['a status', { status: 'invited' }],
    ['a role held across the organisation', { role: 'admin' }],
  ])('finds nobody outside the unit by %s', async (_what, query) => {
    await seedPerson(w.db, tree.org, { displayName: 'Gus', status: 'invited' });
    await w.signedIn(tree.org, 'admin');

    const res = await get('/people', query);

    expect(res.status).toBe(200);
    expect(namesOf(res.body)).toEqual([]);
  });

  it('searches inside the unit', async () => {
    expect(namesOf((await get('/people', { q: 'BO@' })).body)).toEqual(['Bo']);
  });

  it('lists the people of every unit the caller holds, once each', async () => {
    const two = await w.signedIn(tree.org);
    await w.giveOver(tree.org, two.id, tree.north);
    await w.giveOver(tree.org, two.id, tree.leeds);
    await w.giveOver(tree.org, two.id, tree.support);

    expect(namesOf((await get('/people', {}, two)).body)).toEqual(['Bo', 'Cy', 'Eve']);
  });

  it('follows a unit that moves in or out', async () => {
    const move = (parentId: string) =>
      w.db.update(schema.orgUnits).set({ parentId }).where(eq(schema.orgUnits.id, tree.support));

    await move(tree.sales);
    const inside = await get('/people');
    await move(tree.head);
    const outside = await get('/people');

    expect(namesOf(inside.body)).toEqual(['Ada', 'Bo', 'Cy', 'Eve']);
    expect(namesOf(outside.body)).toEqual(['Ada', 'Bo', 'Cy']);
  });

  it('lists everyone to someone who also holds it across the organisation', async () => {
    const wide = await w.signedIn(tree.org, 'manager');
    const both = await w.signedIn(tree.org, 'manager');
    await w.giveOver(tree.org, both.id, tree.leeds);

    const everyone = PeoplePage.parse((await get('/people', {}, wide)).body);
    const seen = PeoplePage.parse((await get('/people', {}, both)).body);

    expect(seen).toEqual(everyone);
    expect(seen.items.map((item) => item.displayName)).toEqual(
      expect.arrayContaining(['Ada', 'Di', 'Eve', 'Flo']),
    );
  });

  it('answers a search for an email outside the unit exactly as for one nobody has', async () => {
    const exists = await get('/people', { q: 'flo@example.test' });
    const nobody = await get('/people', { q: 'nobody@example.test' });

    expect(exists.status).toBe(200);
    expect(exists.body).toEqual(nobody.body);
    expect(exists.body).toEqual({ items: [], nextCursor: null });
  });

  it('says there is no next page when the only people left are outside the unit', async () => {
    const { body } = await get('/people', { limit: '3' });

    expect(namesOf(body)).toEqual(['Ada', 'Bo', 'Cy']);
    expect(PeoplePage.parse(body).nextCursor).toBeNull();
  });

  it('lists nobody for a unit with no people in it', async () => {
    const empty = await seedUnit(w.db, tree.org, { name: 'Empty' });
    const caller = await w.signedIn(tree.org);
    await w.giveOver(tree.org, caller.id, empty);

    const res = await get('/people', {}, caller);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], nextCursor: null });
  });

  it('never gives a person twice across pages, in two of the units or placed by two sources', async () => {
    const [north, south] = [
      await seedUnit(w.db, tree.org, { name: 'Twice north' }),
      await seedUnit(w.db, tree.org, { name: 'Twice south' }),
    ];
    const caller = await w.signedIn(tree.org);
    await w.giveOver(tree.org, caller.id, north);
    await w.giveOver(tree.org, caller.id, south);
    for (const displayName of ['Hal', 'Ida', 'Jo']) {
      const userId = await seedPerson(w.db, tree.org, { displayName });
      const row = { organisationId: tree.org, orgUnitId: north, userId };
      await w.db
        .insert(schema.orgUnitMembers)
        .values([row, { ...row, source: 'hr' }, { ...row, orgUnitId: south }]);
    }

    const first = PeoplePage.parse((await get('/people', { limit: '2' }, caller)).body);
    const cursor = first.nextCursor ?? '';
    const second = PeoplePage.parse((await get('/people', { limit: '2', cursor }, caller)).body);

    expect([namesOf(first), namesOf(second)]).toEqual([['Hal', 'Ida'], ['Jo']]);
    expect(second.nextCursor).toBeNull();
  });

  it.each([
    ['out of the unit hides its people from the next page', 'out', []],
    ['into the unit shows its people on the next page', 'in', ['Kim', 'Lee', 'Max']],
  ])('a unit moved %s', async (_what, way, expected) => {
    const mine = await seedUnit(w.db, tree.org, { name: `Mine ${way}` });
    const [inside, outside] = [mine, tree.support];
    const moving = await seedUnit(w.db, tree.org, {
      name: `Moving ${way}`,
      parentId: way === 'out' ? inside : outside,
    });
    const caller = await w.signedIn(tree.org);
    await w.giveOver(tree.org, caller.id, mine);
    await place(w.db, tree.org, mine, await seedPerson(w.db, tree.org, { displayName: 'Abe' }));
    await place(w.db, tree.org, mine, await seedPerson(w.db, tree.org, { displayName: 'Bea' }));
    for (const displayName of ['Kim', 'Lee', 'Max']) {
      await place(w.db, tree.org, moving, await seedPerson(w.db, tree.org, { displayName }));
    }

    // One person past the page has to be there for a next page, so the page is of one.
    const first = PeoplePage.parse((await get('/people', { limit: '1' }, caller)).body);
    await w.db
      .update(schema.orgUnits)
      .set({ parentId: way === 'out' ? outside : inside })
      .where(eq(schema.orgUnits.id, moving));
    const cursor = first.nextCursor ?? '';
    const second = await get('/people', { cursor }, caller);

    expect(namesOf(first)).toEqual(['Abe']);
    expect(second.status).toBe(200);
    expect(namesOf(second.body)).toEqual(['Bea', ...expected]);
  });

  it('is refused to someone who holds nothing', async () => {
    expect((await get('/people', {}, await w.signedIn(tree.org))).status).toBe(403);
  });
});

describe('GET /people/:id for someone who holds manager over a unit', () => {
  it('answers a person below the unit', async () => {
    const res = await get(`/people/${ids.Bo}`);

    expect(res.status).toBe(200);
    expect(Person.parse(res.body)).toMatchObject({ id: ids.Bo, displayName: 'Bo' });
  });

  it('answers 404 in the same words for anyone else, whether they exist or not', async () => {
    const theirs = await seedPerson(w.db, await seedOrganisation(w.db));
    const outside = [ids.Di, ids.Eve, ids.Flo, theirs, crypto.randomUUID()];

    for (const id of outside) {
      const res = await get(`/people/${id}`);
      expect(res.status).toBe(404);
      expect(ErrorBody.parse(res.body).error).toMatchObject({
        code: 'not_found',
        message: 'There is no such person',
      });
    }
  });
});

describe('changing people, for someone who holds manager over a unit', () => {
  it.each([
    ['post', '/people'],
    ['patch', '/people/:id'],
    ['post', '/people/:id/deactivate'],
    ['post', '/people/:id/reactivate'],
    ['put', '/people/:id/roles/author'],
    ['delete', '/people/:id/roles/author'],
  ] as const)('is refused: %s %s', async (method, path) => {
    const res = await w.as(manager)[method](path.replace(':id', ids.Ada)).send({});

    expect(res.status).toBe(403);
  });
});
