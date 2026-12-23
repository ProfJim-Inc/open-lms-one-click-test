import { createLogger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import request, { type Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, MeResponse } from '@open-lms/contracts';
import { schema, type Database } from '@open-lms/db';
import { seedOrganisation, seedPerson, seedUnit } from '@open-lms/db/testing';
import {
  openWorld,
  place,
  seedTree,
  type Caller,
  type Calls,
  type Tree,
  type World,
} from '../../__tests__/org-tree-world.js';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { type RouteInfo } from '../../http/route.js';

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

const codeOf = (res: Response) => ErrorBody.parse(res.body).error.code;

const declared = (): RouteInfo[] => w.app.locals.routes as RouteInfo[];

const treeRoutes = (): RouteInfo[] => declared().filter((r) => r.path.startsWith('/org-units'));

const OVER_UNIT = { permission: 'people.read', over: 'unit' };

/** A manager over one unit only, with no role across the organisation. */
async function managerOver(unit: string, organisationId = tree.org): Promise<Caller> {
  const manager = await w.signedIn(organisationId);
  await w.giveOver(organisationId, manager.id, unit);
  return manager;
}

// Fills the ids of a declared path, so the list of routes itself drives the test.
const filled = (path: string, unit: string, person: string) =>
  path.replace(':id', unit).replace(':userId', person).replace(':role', 'manager');

describe('the routes of the organisation tree', () => {
  it('each say who may call them, as the app lists them', () => {
    expect(treeRoutes()).toEqual([
      { method: 'get', path: '/org-units', access: OVER_UNIT },
      { method: 'get', path: '/org-units/:id', access: OVER_UNIT },
      { method: 'post', path: '/org-units', access: 'org.manage' },
      { method: 'patch', path: '/org-units/:id', access: 'org.manage' },
      { method: 'delete', path: '/org-units/:id', access: 'org.manage' },
      { method: 'get', path: '/org-units/:id/members', access: OVER_UNIT },
      { method: 'put', path: '/org-units/:id/members/:userId', access: 'people.manage' },
      { method: 'delete', path: '/org-units/:id/members/:userId', access: 'people.manage' },
      { method: 'get', path: '/org-units/:id/roles', access: 'roles.manage' },
      { method: 'put', path: '/org-units/:id/roles/:role/people/:userId', access: 'roles.manage' },
      {
        method: 'delete',
        path: '/org-units/:id/roles/:role/people/:userId',
        access: 'roles.manage',
      },
    ]);
  });

  it('ask to sign in, every one of them', async () => {
    for (const route of treeRoutes()) {
      const res = await request(w.app)[route.method](filled(route.path, tree.sales, admin.id));

      expect(res.status, `${route.method} ${route.path}`).toBe(401);
    }
  });

  it('answer 500 in the error shape, and stay up, when no database is wired', async () => {
    const app = createApp({ authenticate: signedInAs(PERSON) });

    const res = await request(app).get(`/org-units/${tree.sales}`);

    expect(res.status).toBe(500);
    expect(codeOf(res)).toBe('internal');
    expect((await request(app).get('/health')).status).toBe(200);
  });
});

describe('a role held over one unit', () => {
  it('shows in GET /me as a unit role, and adds nothing to the permissions', async () => {
    const manager = await managerOver(tree.sales);

    const res = await w.as(manager).get('/me');

    expect(res.status).toBe(200);
    expect(MeResponse.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({
      roles: [],
      permissions: [],
      unitRoles: [
        { orgUnitId: tree.sales, role: 'manager', permissions: ['people.read', 'progress.read'] },
      ],
    });
  });

  it('leaves GET /me without the field for a person who holds none', async () => {
    const res = await w.as(admin).get('/me');

    expect(res.body).not.toHaveProperty('unitRoles');
  });

  it('opens no route that asks for a permission across the organisation', async () => {
    const manager = await managerOver(tree.sales);
    const plain = declared().filter(
      (r) => typeof r.access === 'string' && !['public', 'signed-in'].includes(r.access),
    );

    expect(plain.length).toBeGreaterThanOrEqual(8);
    for (const route of plain) {
      const path = filled(route.path, tree.sales, manager.id);
      const res = await w.as(manager)[route.method](path);

      expect(res.status, `${route.method} ${route.path}`).toBe(403);
      expect(codeOf(res)).toBe('forbidden');
    }
  });

  it('changed nothing while being refused', async () => {
    const manager = await managerOver(tree.south);
    const calls = w.as(manager);

    await calls.post('/org-units').send({ name: 'By a manager', kind: 'team' });
    await calls.patch(`/org-units/${tree.south}`).send({ name: 'Renamed by a manager' });
    await calls.delete(`/org-units/${tree.south}`);

    const units = await w.db.query.orgUnits.findMany({
      where: (unit, { eq }) => eq(unit.organisationId, tree.org),
    });
    expect(units.map((unit) => unit.name)).not.toContain('By a manager');
    expect(units.find((unit) => unit.id === tree.south)?.name).toBe('Sales South');
  });

  it.each(['admin', 'author', 'unknown'])(
    'gives nothing when the role stored over the unit is "%s"',
    async (role) => {
      const person = await w.signedIn(tree.org);
      await w.db
        .insert(schema.roleAssignments)
        .values({ organisationId: tree.org, userId: person.id, orgUnitId: tree.sales, role });

      expect((await w.as(person).get(`/org-units/${tree.sales}`)).status).toBe(403);
      expect((await w.as(person).post('/org-units').send({ name: 'x', kind: 'team' })).status).toBe(
        403,
      );
      expect((await w.as(person).get('/me')).body).not.toHaveProperty('unitRoles');
    },
  );

  it('answers 403 on the tree for a person who holds no unit and may not see people', async () => {
    const nobody = await w.signedIn(tree.org);

    for (const route of treeRoutes().filter((r) => typeof r.access !== 'string')) {
      const res = await w.as(nobody)[route.method](filled(route.path, tree.sales, nobody.id));

      expect(res.status, `${route.method} ${route.path}`).toBe(403);
    }
  });
});

describe('what a person who holds a role over a unit may read', () => {
  // The three routes open to them, asked about one unit.
  const reads = async (calls: Calls, unit: string) => {
    const answers = await Promise.all([
      calls.get(`/org-units/${unit}`),
      calls.get(`/org-units?parentId=${unit}`),
      calls.get(`/org-units/${unit}/members`),
    ]);
    return answers.map((res) => res.status);
  };
  const ALLOWED = [200, 200, 200];
  const NOT_THERE = [404, 404, 404];
  const NOT_ALLOWED = [403, 403, 403];

  it('is the unit and everything below it', async () => {
    const calls = w.as(await managerOver(tree.sales));

    expect(await reads(calls, tree.sales)).toEqual(ALLOWED);
    expect(await reads(calls, tree.north)).toEqual(ALLOWED);
    expect(await reads(calls, tree.leeds)).toEqual(ALLOWED);
  });

  it('is not the unit beside it, nor the unit above it: those answer 404', async () => {
    const calls = w.as(await managerOver(tree.sales));

    expect(await reads(calls, tree.support)).toEqual(NOT_THERE);
    expect(await reads(calls, tree.head)).toEqual(NOT_THERE);
  });

  it('is not a unit of another organisation', async () => {
    const calls = w.as(await managerOver(tree.sales));
    const theirs = await seedUnit(w.db, await seedOrganisation(w.db));

    expect(await reads(calls, theirs)).toEqual(NOT_THERE);
  });

  it('changes at once when a unit is moved out of theirs, and back', async () => {
    const org = await seedOrganisation(w.db);
    const mine = await seedUnit(w.db, org, { name: 'Mine' });
    const elsewhere = await seedUnit(w.db, org, { name: 'Elsewhere' });
    const moved = await seedUnit(w.db, org, { name: 'Moved', parentId: mine });
    const below = await seedUnit(w.db, org, { name: 'Below moved', parentId: moved });
    const orgAdmin = await w.signedIn(org, 'admin');
    const calls = w.as(await managerOver(mine, org));
    expect(await reads(calls, below)).toEqual(ALLOWED);

    await w.as(orgAdmin).patch(`/org-units/${moved}`).send({ parentId: elsewhere });

    expect(await reads(calls, moved)).toEqual(NOT_THERE);
    expect(await reads(calls, below)).toEqual(NOT_THERE);

    await w.as(orgAdmin).patch(`/org-units/${moved}`).send({ parentId: mine });

    expect(await reads(calls, below)).toEqual(ALLOWED);
  });

  it('follows the unit they hold when that unit itself is moved', async () => {
    const org = await seedOrganisation(w.db);
    const mine = await seedUnit(w.db, org, { name: 'Mine' });
    const elsewhere = await seedUnit(w.db, org, { name: 'Elsewhere' });
    const orgAdmin = await w.signedIn(org, 'admin');
    const calls = w.as(await managerOver(mine, org));

    await w.as(orgAdmin).patch(`/org-units/${mine}`).send({ parentId: elsewhere });

    expect(await reads(calls, mine)).toEqual(ALLOWED);
    expect(await reads(calls, elsewhere)).toEqual(NOT_THERE);
  });

  it('ends at once when the role is removed: 403, they hold nothing any more', async () => {
    const manager = await managerOver(tree.sales);

    const removed = await w
      .as(admin)
      .delete(`/org-units/${tree.sales}/roles/manager/people/${manager.id}`);

    expect(removed.status).toBe(200);
    expect(await reads(w.as(manager), tree.sales)).toEqual(NOT_ALLOWED);
  });

  it('ends for that unit when the role is removed and they still hold another: 404', async () => {
    const manager = await managerOver(tree.sales);
    await w.giveOver(tree.org, manager.id, tree.support);

    await w.as(admin).delete(`/org-units/${tree.sales}/roles/manager/people/${manager.id}`);

    expect(await reads(w.as(manager), tree.sales)).toEqual(NOT_THERE);
    expect(await reads(w.as(manager), tree.support)).toEqual(ALLOWED);
  });

  it('ends when the unit is deleted, as a sync would delete it', async () => {
    const org = await seedOrganisation(w.db);
    const mine = await seedUnit(w.db, org, { name: 'Deleted by a sync' });
    const manager = await managerOver(mine, org);
    expect(await reads(w.as(manager), mine)).toEqual(ALLOWED);

    await w.db.execute(`delete from org_units where id = '${mine}'`);

    expect(await reads(w.as(manager), mine)).toEqual(NOT_ALLOWED);
  });

  it('is nothing once they are deactivated', async () => {
    const manager = await managerOver(tree.sales);
    await w.db.execute(
      `update users set status = 'deactivated', deactivated_at = now() where id = '${manager.id}'`,
    );

    const res = await w.as(manager).get(`/org-units/${tree.sales}`);

    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('deactivated');
  });
});

describe('an id from another organisation', () => {
  let other: string;
  let theirUnit: string;
  let theirPerson: string;
  let ourPerson: string;

  beforeAll(async () => {
    other = await seedOrganisation(w.db);
    theirUnit = await seedUnit(w.db, other, { name: 'Their unit' });
    theirPerson = await seedPerson(w.db, other, { status: 'active' });
    await place(w.db, other, theirUnit, theirPerson);
    await w.giveOver(other, theirPerson, theirUnit);
    ourPerson = await seedPerson(w.db, tree.org, { status: 'active' });
  });

  const snapshot = async () => ({
    units: await w.db.query.orgUnits.findMany({
      where: (unit, { eq }) => eq(unit.organisationId, other),
    }),
    members: await w.db.query.orgUnitMembers.findMany({
      where: (member, { eq }) => eq(member.organisationId, other),
    }),
    roles: await w.db.query.roleAssignments.findMany({
      where: (row, { eq }) => eq(row.organisationId, other),
    }),
    ours: await w.db.query.orgUnitMembers.findMany({
      where: (member, { eq }) => eq(member.userId, theirPerson),
    }),
  });

  type Ask = (calls: Calls) => PromiseLike<Response>;

  const UNITS = '/org-units';
  const UNIT = '/org-units/:id';
  const MEMBERS = '/org-units/:id/members';
  const MEMBER = '/org-units/:id/members/:userId';
  const ROLES = '/org-units/:id/roles';
  const ROLE = '/org-units/:id/roles/:role/people/:userId';

  // What is asked, the route it reaches as the app lists it, and the call.
  const cases = (): [string, string, Ask][] => [
    ['children of their unit', `get ${UNITS}`, (c) => c.get(`/org-units?parentId=${theirUnit}`)],
    [
      'a search under their unit',
      `get ${UNITS}`,
      (c) => c.get(`/org-units?q=a&parentId=${theirUnit}`),
    ],
    ['their unit', `get ${UNIT}`, (c) => c.get(`/org-units/${theirUnit}`)],
    [
      'a new unit under theirs',
      `post ${UNITS}`,
      (c) => c.post('/org-units').send({ name: 'Under theirs', kind: 'team', parentId: theirUnit }),
    ],
    [
      'a new name for their unit',
      `patch ${UNIT}`,
      (c) => c.patch(`/org-units/${theirUnit}`).send({ name: 'Ours' }),
    ],
    [
      'our unit moved under theirs',
      `patch ${UNIT}`,
      (c) => c.patch(`/org-units/${tree.south}`).send({ parentId: theirUnit }),
    ],
    ['their unit deleted', `delete ${UNIT}`, (c) => c.delete(`/org-units/${theirUnit}`)],
    ['the people of their unit', `get ${MEMBERS}`, (c) => c.get(`/org-units/${theirUnit}/members`)],
    [
      'our person placed in their unit',
      `put ${MEMBER}`,
      (c) => c.put(`/org-units/${theirUnit}/members/${ourPerson}`),
    ],
    [
      'their person placed in our unit',
      `put ${MEMBER}`,
      (c) => c.put(`/org-units/${tree.south}/members/${theirPerson}`),
    ],
    [
      'their person removed from their unit',
      `delete ${MEMBER}`,
      (c) => c.delete(`/org-units/${theirUnit}/members/${theirPerson}`),
    ],
    [
      'their person removed from our unit',
      `delete ${MEMBER}`,
      (c) => c.delete(`/org-units/${tree.south}/members/${theirPerson}`),
    ],
    [
      'who holds a role over their unit',
      `get ${ROLES}`,
      (c) => c.get(`/org-units/${theirUnit}/roles`),
    ],
    [
      'our person given a role over their unit',
      `put ${ROLE}`,
      (c) => c.put(`/org-units/${theirUnit}/roles/manager/people/${ourPerson}`),
    ],
    [
      'their person given a role over our unit',
      `put ${ROLE}`,
      (c) => c.put(`/org-units/${tree.south}/roles/manager/people/${theirPerson}`),
    ],
    [
      'the role of their person over their unit removed',
      `delete ${ROLE}`,
      (c) => c.delete(`/org-units/${theirUnit}/roles/manager/people/${theirPerson}`),
    ],
    [
      'a role of their person over our unit removed',
      `delete ${ROLE}`,
      (c) => c.delete(`/org-units/${tree.south}/roles/manager/people/${theirPerson}`),
    ],
  ];

  it('answers 404 on every route, even for an IT admin, and nothing there changes', async () => {
    const itAdmin = await w.signedIn(tree.org, 'it_admin');
    const before = await snapshot();

    for (const [name, , ask] of cases()) {
      const res = await ask(w.as(itAdmin));

      expect(res.status, name).toBe(404);
      expect(codeOf(res), name).toBe('not_found');
      expect(JSON.stringify(res.body), name).not.toContain('Their unit');
    }
    expect(await snapshot()).toEqual(before);
  });

  it('is tried on every route of the tree, so a new route without a case fails here', () => {
    const tried = new Set(cases().map(([, route]) => route));
    const listed = treeRoutes().map((route) => `${route.method} ${route.path}`);

    expect([...tried].sort()).toEqual([...listed].sort());
  });
});

describe('a failure in the database', () => {
  it('reaches neither the answer nor the log with its SQL, an email or the token', async () => {
    const failing = {
      select: () => {
        throw Object.assign(new Error('Failed query: select "email" from "users" where ...'), {
          query: 'select "email" from "users" where "email" = $1',
          params: ['ada@example.test'],
        });
      },
    } as unknown as Database;
    const capture = captureLogs();
    const logger = createLogger({ service: 'api', destination: capture.stream });
    const app = createApp({ authenticate: signedInAs(PERSON), db: failing, logger });

    const res = await request(app)
      .get(`/org-units/${tree.sales}`)
      .set('Authorization', 'Bearer token-that-must-not-be-written');

    expect(res.status).toBe(500);
    expect(res.body.error).toMatchObject({ code: 'internal', message: 'Something went wrong' });
    const written = JSON.stringify(res.body) + JSON.stringify(capture.lines());
    expect(written).not.toContain('from "users"');
    expect(written).not.toContain('Failed query');
    expect(written).not.toContain('@example.test');
    expect(written).not.toContain('token-that-must-not-be-written');
  });
});
