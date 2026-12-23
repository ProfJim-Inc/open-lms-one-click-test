import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ErrorBody,
  OrgUnitMemberList,
  OrgUnitMemberRemoved,
  OrgUnitMembership,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedOrganisation, seedPerson, seedUnit } from '@open-lms/db/testing';
import {
  openWorld,
  place,
  seedTree,
  type Caller,
  type Tree,
  type World,
} from '../../__tests__/org-tree-world.js';
import { encodeCursor } from '../../http/cursor.js';

const { orgUnitMembers } = schema;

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

const errorOf = (body: unknown) => ErrorBody.parse(body).error;

const person = (displayName: string | null, organisationId = tree.org) =>
  seedPerson(w.db, organisationId, { displayName, status: 'active' });

const rename = (id: string, displayName: string) =>
  w.db.update(schema.users).set({ displayName }).where(eq(schema.users.id, id));

const placedBySync = (orgUnitId: string, userId: string) =>
  w.db.insert(orgUnitMembers).values({ organisationId: tree.org, orgUnitId, userId, source: 'hr' });

const placesOf = (orgUnitId: string, userId: string) =>
  w.db.query.orgUnitMembers.findMany({
    where: (member, { and, eq }) => and(eq(member.orgUnitId, orgUnitId), eq(member.userId, userId)),
  });

const peopleIn = (body: unknown): (string | null)[] =>
  (body as { items: { displayName: string | null }[] }).items.map((item) => item.displayName);

describe('GET /org-units/:id/members', () => {
  let unit: string;
  let below: string;
  let ada: string;

  beforeAll(async () => {
    unit = await seedUnit(w.db, tree.org, { name: 'Listed', parentId: tree.support });
    below = await seedUnit(w.db, tree.org, { name: 'Listed below', parentId: unit });
    ada = await person('Ada');
    await place(w.db, tree.org, unit, ada);
    await placedBySync(unit, ada);
    await place(w.db, tree.org, unit, await person('Cy'));
    await place(w.db, tree.org, unit, await person(null));
    await place(w.db, tree.org, below, await person('Bo'));
    await place(w.db, tree.org, below, ada);
  });

  it('lists the people of the unit once each, by name, with how they got there', async () => {
    const res = await w.as(admin).get(`/org-units/${unit}/members`);

    expect(res.status).toBe(200);
    expect(OrgUnitMemberList.parse(res.body)).toEqual(res.body);
    expect(peopleIn(res.body)).toEqual(['Ada', 'Cy', null]);
    expect(res.body.items[0]).toMatchObject({ id: ada, status: 'active' });
    const memberships = res.body.items[0].memberships as OrgUnitMembership[];
    expect(memberships.map((m) => [m.orgUnitId, m.source]).sort()).toEqual([
      [unit, 'hr'],
      [unit, 'manual'],
    ]);
    expect(new Date(memberships[0].addedAt).toISOString()).toBe(memberships[0].addedAt);
  });

  it('also lists the people of the units below when asked', async () => {
    const res = await w.as(admin).get(`/org-units/${unit}/members?descendants=true`);

    expect(peopleIn(res.body)).toEqual(['Ada', 'Bo', 'Cy', null]);
  });

  it('searches by a part of the name or the email', async () => {
    const res = await w.as(admin).get(`/org-units/${unit}/members?q=AD`);

    expect(peopleIn(res.body)).toEqual(['Ada']);
  });

  it('pages by name: the cursor of one page starts the next', async () => {
    const path = `/org-units/${unit}/members?descendants=true&limit=3`;
    const first = await w.as(admin).get(path);
    const second = await w.as(admin).get(`${path}&cursor=${first.body.nextCursor}`);

    expect(peopleIn(first.body)).toEqual(['Ada', 'Bo', 'Cy']);
    expect(peopleIn(second.body)).toEqual([null]);
    expect(second.body.nextCursor).toBeNull();
  });

  it('hands out a cursor with the name and id of who was last, and no email', async () => {
    const page = await w.as(admin).get(`/org-units/${unit}/members?descendants=true&limit=3`);

    const held = JSON.parse(Buffer.from(page.body.nextCursor as string, 'base64url').toString());
    expect(held).toEqual({ name: 'Cy', id: page.body.items[2].id });
  });

  it('skips nobody when the last person of a page is renamed before the next', async () => {
    const path = `/org-units/${unit}/members?descendants=true&limit=1`;
    const first = await w.as(admin).get(path);
    await rename(ada, 'Zoe');

    const rest = await w
      .as(admin)
      .get(`${path.replace('limit=1', 'limit=10')}&cursor=${first.body.nextCursor}`);
    await rename(ada, 'Ada');

    expect(peopleIn(first.body)).toEqual(['Ada']);
    expect(peopleIn(rest.body)).toEqual(['Bo', 'Cy', 'Zoe', null]);
  });

  it.each([
    ['longer than any cursor', `B${'b'.repeat(6000)}`],
    ['made of what JSON has to escape', `B${'"\\'.repeat(3000)}`],
    ['made of characters outside the basic plane', `B${'\u{1F600}'.repeat(3000)}`],
  ])('walks past a person whose name is %s, with short cursors', async (what, long) => {
    const crowded = await seedUnit(w.db, tree.org, {
      name: `Long ${what}`,
      parentId: tree.support,
    });
    for (const name of ['Ada', long, 'Cy']) {
      await place(w.db, tree.org, crowded, await person(name));
    }

    const seen: (string | null)[] = [];
    let cursor: string | null = '';
    while (cursor !== null && seen.length <= 3) {
      const res = await w
        .as(admin)
        .get(`/org-units/${crowded}/members?limit=1${cursor && `&cursor=${cursor}`}`);
      expect(res.status).toBe(200);
      seen.push(...peopleIn(res.body));
      cursor = res.body.nextCursor as string | null;
      expect((cursor ?? '').length).toBeLessThan(2500);
    }

    expect(seen).toEqual(['Ada', long, 'Cy']);
  });

  it('skips nobody when a person with a long name ends a page and is renamed', async () => {
    const crowded = await seedUnit(w.db, tree.org, {
      name: 'Renamed long',
      parentId: tree.support,
    });
    const long = await person(`B${'b'.repeat(6000)}`);
    for (const id of [await person('Ada'), long, await person('Cy'), await person('Di')]) {
      await place(w.db, tree.org, crowded, id);
    }
    const path = `/org-units/${crowded}/members?limit=2`;
    const first = await w.as(admin).get(path);
    await rename(long, 'Zed');

    const rest = await w.as(admin).get(`${path}&cursor=${first.body.nextCursor}`);

    expect(peopleIn(first.body)).toEqual(['Ada', `B${'b'.repeat(6000)}`]);
    expect(peopleIn(rest.body)).toEqual(['Cy', 'Di']);
  });

  it('stays inside the unit whatever the cursor says', async () => {
    const outsider = await person('Aaron');
    await place(w.db, tree.org, tree.leeds, outsider);
    const forged = encodeCursor({ name: '', id: outsider });

    const res = await w.as(admin).get(`/org-units/${unit}/members?cursor=${forged}`);

    expect(peopleIn(res.body)).toEqual(['Ada', 'Cy', null]);
  });

  it('answers 404 with or without a cursor for a unit outside what the caller holds', async () => {
    const holder = await w.signedIn(tree.org);
    await w.giveOver(tree.org, holder.id, unit);
    const outsider = await person('Abel');
    await place(w.db, tree.org, tree.leeds, outsider);
    const path = `/org-units/${tree.leeds}/members`;
    const forged = encodeCursor({ name: 'A', id: outsider });
    const long = encodeCursor({ name: 'A', id: outsider, whole: 'a'.repeat(64) });

    for (const query of ['', `?cursor=${forged}`, `?cursor=${long}`]) {
      const res = await w.as(holder).get(path + query);

      expect(res.status).toBe(404);
      expect(errorOf(res.body).code).toBe('not_found');
    }
  });

  it('answers 404 for a unit of another organisation', async () => {
    const other = await seedOrganisation(w.db);
    const theirs = await seedUnit(w.db, other);
    await place(w.db, other, theirs, await person('Theirs', other));

    const res = await w.as(admin).get(`/org-units/${theirs}/members`);

    expect(res.status).toBe(404);
    expect(errorOf(res.body).code).toBe('not_found');
  });

  it.each([
    ['a page size over 100', 'limit=101'],
    ['a page size of 0', 'limit=0'],
    ['a descendants value that is not true or false', 'descendants=yes'],
    ['search text over 100 characters', `q=${'a'.repeat(101)}`],
    ['a cursor that is not one', 'cursor=abc'],
    [
      'a cursor with more than a place in the list',
      `cursor=${encodeCursor({ name: 'a', id: crypto.randomUUID(), organisationId: 'x' })}`,
    ],
    ['a query field it does not know', 'unit=1'],
  ])('answers 400 for %s', async (_case, query) => {
    const res = await w.as(admin).get(`/org-units/${unit}/members?${query}`);

    expect(res.status).toBe(400);
    expect(errorOf(res.body).code).toBe('validation_failed');
  });
});

describe('the people of a unit, for a person who holds a role over one unit', () => {
  let manager: Caller;

  beforeAll(async () => {
    manager = await w.signedIn(tree.org);
    await w.giveOver(tree.org, manager.id, tree.sales);
    await place(w.db, tree.org, tree.leeds, await person('In Leeds'));
    await place(w.db, tree.org, tree.head, await person('In head office'));
  });

  it('are listed for the unit they hold, with the units below when asked', async () => {
    const res = await w.as(manager).get(`/org-units/${tree.sales}/members?descendants=true`);

    expect(res.status).toBe(200);
    expect(peopleIn(res.body)).toContain('In Leeds');
    expect(peopleIn(res.body)).not.toContain('In head office');
  });

  it('are listed for a unit below the one they hold', async () => {
    expect((await w.as(manager).get(`/org-units/${tree.leeds}/members`)).status).toBe(200);
  });

  it('answer 404 for the unit above, with or without the units below', async () => {
    for (const query of ['', '?descendants=true']) {
      const res = await w.as(manager).get(`/org-units/${tree.head}/members${query}`);

      expect(res.status).toBe(404);
    }
  });

  it('answer 404 for the unit beside it', async () => {
    expect((await w.as(manager).get(`/org-units/${tree.support}/members`)).status).toBe(404);
  });

  it('cannot be changed by them: placing and removing need the permission across the organisation', async () => {
    const someone = await person('Someone');

    const put = await w.as(manager).put(`/org-units/${tree.sales}/members/${someone}`);
    const del = await w.as(manager).delete(`/org-units/${tree.sales}/members/${someone}`);

    expect(put.status).toBe(403);
    expect(del.status).toBe(403);
    expect(await placesOf(tree.sales, someone)).toEqual([]);
  });
});

describe('PUT /org-units/:id/members/:userId', () => {
  it('places the person by hand and answers the place', async () => {
    const someone = await person('Placed');

    const res = await w.as(admin).put(`/org-units/${tree.south}/members/${someone}`);

    expect(res.status).toBe(200);
    expect(OrgUnitMembership.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({ orgUnitId: tree.south, source: 'manual' });
    expect(await placesOf(tree.south, someone)).toEqual([
      expect.objectContaining({ organisationId: tree.org, source: 'manual' }),
    ]);
  });

  it('answers the same place the second time, and writes nothing more', async () => {
    const someone = await person('Placed twice');
    const first = await w.as(admin).put(`/org-units/${tree.south}/members/${someone}`);

    const second = await w.as(admin).put(`/org-units/${tree.south}/members/${someone}`);

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(await placesOf(tree.south, someone)).toHaveLength(1);
  });

  it('adds a place made by hand beside the one a sync made', async () => {
    const someone = await person('Synced too');
    await placedBySync(tree.south, someone);

    await w.as(admin).put(`/org-units/${tree.south}/members/${someone}`);

    expect((await placesOf(tree.south, someone)).map((row) => row.source).sort()).toEqual([
      'hr',
      'manual',
    ]);
  });

  it('answers 409 for a deactivated person, and places nobody', async () => {
    const gone = await seedPerson(w.db, tree.org, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });

    const res = await w.as(admin).put(`/org-units/${tree.south}/members/${gone}`);

    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).not.toContain('@');
    expect(errorOf(res.body)).toMatchObject({
      code: 'conflict',
      message: 'This person is deactivated',
    });
    expect(await placesOf(tree.south, gone)).toEqual([]);
  });

  it('answers 404 for a person of another organisation, and places nobody', async () => {
    const theirs = await person('Theirs', await seedOrganisation(w.db));

    const res = await w.as(admin).put(`/org-units/${tree.south}/members/${theirs}`);

    expect(res.status).toBe(404);
    expect(await placesOf(tree.south, theirs)).toEqual([]);
  });

  it('answers 404 for a unit of another organisation, and places nobody', async () => {
    const theirs = await seedUnit(w.db, await seedOrganisation(w.db));
    const someone = await person('Ours');

    const res = await w.as(admin).put(`/org-units/${theirs}/members/${someone}`);

    expect(res.status).toBe(404);
    expect(await placesOf(theirs, someone)).toEqual([]);
  });

  it('answers 400 for ids that are not ids', async () => {
    expect((await w.as(admin).put(`/org-units/${tree.south}/members/someone`)).status).toBe(400);
    expect((await w.as(admin).put(`/org-units/1/members/${crypto.randomUUID()}`)).status).toBe(400);
  });
});

describe('DELETE /org-units/:id/members/:userId', () => {
  it('removes the place made by hand', async () => {
    const someone = await person('Removed');
    await place(w.db, tree.org, tree.south, someone);

    const res = await w.as(admin).delete(`/org-units/${tree.south}/members/${someone}`);

    expect(res.status).toBe(200);
    expect(OrgUnitMemberRemoved.parse(res.body)).toEqual({ remainingSources: [] });
    expect(await placesOf(tree.south, someone)).toEqual([]);
  });

  it('leaves the place a sync made and says the person is still there because of it', async () => {
    const someone = await person('Still there');
    await place(w.db, tree.org, tree.south, someone);
    await placedBySync(tree.south, someone);

    const res = await w.as(admin).delete(`/org-units/${tree.south}/members/${someone}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ remainingSources: ['hr'] });
    expect((await placesOf(tree.south, someone)).map((row) => row.source)).toEqual(['hr']);
  });

  it('answers 409 when only a sync placed the person, and removes nothing', async () => {
    const someone = await person('Only synced');
    await placedBySync(tree.south, someone);

    const res = await w.as(admin).delete(`/org-units/${tree.south}/members/${someone}`);

    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).not.toContain('@');
    expect(errorOf(res.body)).toMatchObject({
      code: 'conflict',
      details: [{ path: 'source', message: 'hr' }],
    });
    expect(await placesOf(tree.south, someone)).toHaveLength(1);
  });

  it('answers 404 when the person is not in the unit', async () => {
    const someone = await person('Never there');

    const res = await w.as(admin).delete(`/org-units/${tree.south}/members/${someone}`);

    expect(res.status).toBe(404);
    expect(errorOf(res.body).message).toBe('This person is not in this unit');
  });

  it('answers 404 for a unit and a person of another organisation, who stay as they were', async () => {
    const other = await seedOrganisation(w.db);
    const theirUnit = await seedUnit(w.db, other);
    const theirPerson = await person('Theirs', other);
    await place(w.db, other, theirUnit, theirPerson);

    const res = await w.as(admin).delete(`/org-units/${theirUnit}/members/${theirPerson}`);

    expect(res.status).toBe(404);
    expect(await placesOf(theirUnit, theirPerson)).toHaveLength(1);
  });
});
