import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ErrorBody,
  ROLES,
  UNIT_ROLES,
  UnitRoleGrant,
  UnitRoleHolderList,
  UnitRoleRemoved,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedOrganisation, seedPerson, seedUnit } from '@open-lms/db/testing';
import {
  openWorld,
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

const errorOf = (body: unknown) => ErrorBody.parse(body).error;

const person = (displayName: string | null, organisationId = tree.org) =>
  seedPerson(w.db, organisationId, { displayName, status: 'active' });

const givenByGroup = (orgUnitId: string, userId: string) =>
  w.db.insert(schema.roleAssignments).values({
    organisationId: tree.org,
    orgUnitId,
    userId,
    role: 'manager',
    source: 'idp:managers',
  });

const rolesOf = (userId: string) =>
  w.db.query.roleAssignments.findMany({ where: (row, { eq }) => eq(row.userId, userId) });

const role = (unit: string, name: string, userId: string) =>
  `/org-units/${unit}/roles/${name}/people/${userId}`;

const peopleIn = (body: unknown): (string | null)[] =>
  (body as { items: { displayName: string | null }[] }).items.map((item) => item.displayName);

describe('PUT /org-units/:id/roles/:role/people/:userId', () => {
  it('gives the role over the unit by hand and answers it', async () => {
    const someone = await person('Given');

    const res = await w.as(admin).put(role(tree.sales, 'manager', someone));

    expect(res.status).toBe(200);
    expect(UnitRoleGrant.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({ role: 'manager', source: 'manual' });
    expect(await rolesOf(someone)).toEqual([
      expect.objectContaining({
        organisationId: tree.org,
        orgUnitId: tree.sales,
        role: 'manager',
        source: 'manual',
      }),
    ]);
  });

  it('answers the same the second time, and writes nothing more', async () => {
    const someone = await person('Given twice');
    const first = await w.as(admin).put(role(tree.sales, 'manager', someone));

    const second = await w.as(admin).put(role(tree.sales, 'manager', someone));

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(await rolesOf(someone)).toHaveLength(1);
  });

  it('gives a role the person can use at once, over that unit and no further', async () => {
    const manager = await w.signedIn(tree.org);

    await w.as(admin).put(role(tree.north, 'manager', manager.id));

    expect((await w.as(manager).get(`/org-units/${tree.leeds}`)).status).toBe(200);
    expect((await w.as(manager).get(`/org-units/${tree.south}`)).status).toBe(404);
  });

  it('can only be the roles that can be held over a unit', () => {
    expect(UNIT_ROLES).toEqual(['manager']);
  });

  it.each(ROLES.filter((name) => !UNIT_ROLES.some((unitRole) => unitRole === name)))(
    'answers 400 for %s, which cannot be held over a unit, whoever asks',
    async (name) => {
      const itAdmin = await w.signedIn(tree.org, 'it_admin');
      const someone = await person(`Not a unit ${name}`);

      const res = await w.as(itAdmin).put(role(tree.sales, name, someone));

      expect(res.status).toBe(400);
      expect(errorOf(res.body).code).toBe('validation_failed');
      expect(await rolesOf(someone)).toEqual([]);
    },
  );

  it.each(['wizard', 'MANAGER', 'constructor', '__proto__'])(
    'answers 400 for the unknown role "%s"',
    async (name) => {
      const someone = await person(`Unknown ${name}`);

      const res = await w.as(admin).put(role(tree.sales, name, someone));

      expect(res.status).toBe(400);
      expect(await rolesOf(someone)).toEqual([]);
    },
  );

  it('answers 409 for a deactivated person, and gives nothing', async () => {
    const gone = await seedPerson(w.db, tree.org, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });

    const res = await w.as(admin).put(role(tree.sales, 'manager', gone));

    expect(res.status).toBe(409);
    expect(errorOf(res.body).message).toBe('This person is deactivated');
    expect(await rolesOf(gone)).toEqual([]);
  });

  it('answers 404 for a person of another organisation, and gives nothing', async () => {
    const theirs = await person('Theirs', await seedOrganisation(w.db));

    const res = await w.as(admin).put(role(tree.sales, 'manager', theirs));

    expect(res.status).toBe(404);
    expect(await rolesOf(theirs)).toEqual([]);
  });

  it('answers 404 for a unit of another organisation, and gives nothing', async () => {
    const theirs = await seedUnit(w.db, await seedOrganisation(w.db));
    const someone = await person('Ours');

    const res = await w.as(admin).put(role(theirs, 'manager', someone));

    expect(res.status).toBe(404);
    expect(await rolesOf(someone)).toEqual([]);
  });

  it('answers 400 for ids that are not ids', async () => {
    expect((await w.as(admin).put(role(tree.sales, 'manager', 'someone'))).status).toBe(400);
    expect((await w.as(admin).put(role('1', 'manager', crypto.randomUUID()))).status).toBe(400);
  });

  it('refuses a person who holds a role over the unit: they cannot hand out roles', async () => {
    const manager = await w.signedIn(tree.org);
    await w.giveOver(tree.org, manager.id, tree.sales);
    const someone = await person('Not given');

    const res = await w.as(manager).put(role(tree.north, 'manager', someone));

    expect(res.status).toBe(403);
    expect(await rolesOf(someone)).toEqual([]);
  });

  it('refuses a manager across the organisation, who has no say over roles', async () => {
    const manager = await w.signedIn(tree.org, 'manager');
    const someone = await person('Also not given');

    expect((await w.as(manager).put(role(tree.sales, 'manager', someone))).status).toBe(403);
    expect(await rolesOf(someone)).toEqual([]);
  });
});

describe('DELETE /org-units/:id/roles/:role/people/:userId', () => {
  it('removes the role given by hand', async () => {
    const someone = await person('Removed');
    await w.giveOver(tree.org, someone, tree.sales);

    const res = await w.as(admin).delete(role(tree.sales, 'manager', someone));

    expect(res.status).toBe(200);
    expect(UnitRoleRemoved.parse(res.body)).toEqual({ remainingSources: [] });
    expect(await rolesOf(someone)).toEqual([]);
  });

  it('leaves what a sign-in group gave and says the role is still held because of it', async () => {
    const someone = await person('Still held');
    await w.giveOver(tree.org, someone, tree.sales);
    await givenByGroup(tree.sales, someone);

    const res = await w.as(admin).delete(role(tree.sales, 'manager', someone));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ remainingSources: ['idp:managers'] });
    expect((await rolesOf(someone)).map((row) => row.source)).toEqual(['idp:managers']);
  });

  it('answers 409 when only a sign-in group gave it, and removes nothing', async () => {
    const someone = await person('Only by group');
    await givenByGroup(tree.sales, someone);

    const res = await w.as(admin).delete(role(tree.sales, 'manager', someone));

    expect(res.status).toBe(409);
    expect(errorOf(res.body).details).toEqual([{ path: 'source', message: 'idp:managers' }]);
    expect(await rolesOf(someone)).toHaveLength(1);
  });

  it('answers 404 when the role is not held over the unit', async () => {
    const someone = await person('Holds elsewhere');
    await w.giveOver(tree.org, someone, tree.support);

    const res = await w.as(admin).delete(role(tree.sales, 'manager', someone));

    expect(res.status).toBe(404);
    expect(await rolesOf(someone)).toHaveLength(1);
  });

  it('leaves the same role held across the organisation', async () => {
    const someone = await w.signedIn(tree.org, 'manager');
    await w.giveOver(tree.org, someone.id, tree.sales);

    await w.as(admin).delete(role(tree.sales, 'manager', someone.id));

    expect(await rolesOf(someone.id)).toEqual([expect.objectContaining({ orgUnitId: null })]);
  });

  it('takes the access away at once', async () => {
    const manager = await w.signedIn(tree.org);
    await w.giveOver(tree.org, manager.id, tree.sales);
    expect((await w.as(manager).get(`/org-units/${tree.sales}`)).status).toBe(200);

    await w.as(admin).delete(role(tree.sales, 'manager', manager.id));

    expect((await w.as(manager).get(`/org-units/${tree.sales}`)).status).toBe(403);
  });

  it('refuses the IT admin role to anyone who is not an IT admin', async () => {
    const someone = await person('Not touched');

    const res = await w.as(admin).delete(role(tree.sales, 'it_admin', someone));

    expect(res.status).toBe(403);
    expect(errorOf(res.body).code).toBe('forbidden');
  });

  it('lets an IT admin ask, and finds nothing: the database keeps that role off units', async () => {
    const itAdmin = await w.signedIn(tree.org, 'it_admin');
    const someone = await person('Nothing to remove');

    const res = await w.as(itAdmin).delete(role(tree.sales, 'it_admin', someone));

    expect(res.status).toBe(404);
  });

  it('answers 400 for an unknown role', async () => {
    const someone = await person('Unknown role');

    expect((await w.as(admin).delete(role(tree.sales, 'wizard', someone))).status).toBe(400);
  });

  it('answers 404 for a unit and a person of another organisation, who keep the role', async () => {
    const other = await seedOrganisation(w.db);
    const theirUnit = await seedUnit(w.db, other);
    const theirPerson = await person('Theirs', other);
    await w.giveOver(other, theirPerson, theirUnit);

    const res = await w.as(admin).delete(role(theirUnit, 'manager', theirPerson));

    expect(res.status).toBe(404);
    expect(await rolesOf(theirPerson)).toHaveLength(1);
  });

  it('refuses a person who holds a role over the unit', async () => {
    const manager = await w.signedIn(tree.org);
    await w.giveOver(tree.org, manager.id, tree.sales);
    const someone = await person('Kept');
    await w.giveOver(tree.org, someone, tree.north);

    const res = await w.as(manager).delete(role(tree.north, 'manager', someone));

    expect(res.status).toBe(403);
    expect(await rolesOf(someone)).toHaveLength(1);
  });
});

describe('GET /org-units/:id/roles', () => {
  let unit: string;
  let above: string;

  beforeAll(async () => {
    unit = await seedUnit(w.db, tree.org, { name: 'Held', parentId: tree.support });
    const ada = await person('Ada');
    await w.giveOver(tree.org, ada, unit);
    await givenByGroup(unit, ada);
    await w.giveOver(tree.org, await person('Bo'), unit);
    await w.giveOver(tree.org, await person(null), unit);
    above = await person('Above');
    await w.giveOver(tree.org, above, tree.support);
  });

  it('lists who holds a role over exactly this unit, once each, with who gave it', async () => {
    const res = await w.as(admin).get(`/org-units/${unit}/roles`);

    expect(res.status).toBe(200);
    expect(UnitRoleHolderList.parse(res.body)).toEqual(res.body);
    expect(peopleIn(res.body)).toEqual(['Ada', 'Bo', null]);
    const grants = res.body.items[0].roles as UnitRoleGrant[];
    expect(grants.map((grant) => [grant.role, grant.source])).toEqual([
      ['manager', 'idp:managers'],
      ['manager', 'manual'],
    ]);
    expect(new Date(grants[0].givenAt).toISOString()).toBe(grants[0].givenAt);
  });

  it('pages by name: the cursor of one page starts the next', async () => {
    const first = await w.as(admin).get(`/org-units/${unit}/roles?limit=2`);
    const second = await w
      .as(admin)
      .get(`/org-units/${unit}/roles?limit=2&cursor=${first.body.nextCursor}`);

    expect(peopleIn(first.body)).toEqual(['Ada', 'Bo']);
    expect(peopleIn(second.body)).toEqual([null]);
    expect(second.body.nextCursor).toBeNull();
  });

  it('hands out a cursor with the name and id of who was last, and no email', async () => {
    const page = await w.as(admin).get(`/org-units/${unit}/roles?limit=2`);

    const held = JSON.parse(Buffer.from(page.body.nextCursor as string, 'base64url').toString());
    expect(held).toEqual({ name: 'Bo', id: page.body.items[1].id });
  });

  it('stays inside the unit whatever the cursor says', async () => {
    const forged = encodeCursor({ name: '', id: above });

    const res = await w.as(admin).get(`/org-units/${unit}/roles?cursor=${forged}`);

    expect(peopleIn(res.body)).toEqual(['Ada', 'Bo', null]);
  });

  it('answers 404 with a cursor for a unit of another organisation', async () => {
    const other = await seedOrganisation(w.db);
    const theirs = await seedUnit(w.db, other);
    const forged = encodeCursor({ name: 'A', id: above, whole: 'a'.repeat(64) });

    expect((await w.as(admin).get(`/org-units/${theirs}/roles?cursor=${forged}`)).status).toBe(404);
  });

  it('answers 404 for a unit of another organisation', async () => {
    const other = await seedOrganisation(w.db);
    const theirs = await seedUnit(w.db, other);
    await w.giveOver(other, await person('Theirs', other), theirs);

    expect((await w.as(admin).get(`/org-units/${theirs}/roles`)).status).toBe(404);
  });

  it.each([
    ['a page size over 100', 'limit=101'],
    ['a cursor that is not one', 'cursor=abc'],
    ['a cursor without a name', `cursor=${encodeCursor({ id: crypto.randomUUID() })}`],
    ['a query field it does not know', 'q=ada'],
  ])('answers 400 for %s', async (_case, query) => {
    const res = await w.as(admin).get(`/org-units/${unit}/roles?${query}`);

    expect(res.status).toBe(400);
  });

  it('refuses a person who holds a role over the unit', async () => {
    const manager = await w.signedIn(tree.org);
    await w.giveOver(tree.org, manager.id, unit);

    expect((await w.as(manager).get(`/org-units/${unit}/roles`)).status).toBe(403);
  });
});
