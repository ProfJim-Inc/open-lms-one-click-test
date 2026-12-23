import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, PersonUnitRoleList } from '@open-lms/contracts';
import { seedOrganisation, seedPerson } from '@open-lms/db/testing';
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
let admin: Caller;
let lead: string;

beforeAll(async () => {
  w = await openWorld();
  tree = await seedTree(w.db);
  admin = await w.signedIn(tree.org, 'admin');
  lead = await seedPerson(w.db, tree.org, { displayName: 'Lee', status: 'active' });
  await place(w.db, tree.org, tree.sales, lead);
  await w.giveOver(tree.org, lead, tree.sales);
  await w.giveOver(tree.org, lead, tree.support);
});

afterAll(async () => {
  await w.close();
});

const unitRoles = (id: string, caller = admin) => w.as(caller).get(`/people/${id}/unit-roles`);
const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;

describe('GET /people/:id/unit-roles', () => {
  it('lists the units a person holds a role over, in the contract shape', async () => {
    const res = await unitRoles(lead);
    expect(res.status).toBe(200);
    const { items, more } = PersonUnitRoleList.parse(res.body);
    expect(items).toEqual([
      { orgUnitId: tree.sales, unitName: 'Sales', role: 'manager', sources: ['manual'] },
      { orgUnitId: tree.support, unitName: 'Support', role: 'manager', sources: ['manual'] },
    ]);
    expect(more).toBe(false);
  });

  it('answers an empty list for a person who holds none', async () => {
    const res = await unitRoles(admin.id);
    expect(res.body).toEqual({ items: [], more: false });
  });

  it.each([
    ['a manager across the organisation', ['manager']],
    ['a creator', ['author']],
    ['a person with no role', []],
  ])('refuses %s, who may not manage roles', async (_who, roles) => {
    const res = await unitRoles(lead, await w.signedIn(tree.org, ...roles));
    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
  });

  it('refuses a person who manages only a team, even for someone in it', async () => {
    const teamManager = await w.signedIn(tree.org);
    await w.giveOver(tree.org, teamManager.id, tree.sales);
    expect((await unitRoles(lead, teamManager)).status).toBe(403);
  });

  it('answers 404 for a person of another organisation', async () => {
    const stranger = await seedPerson(w.db, await seedOrganisation(w.db));
    const res = await unitRoles(stranger);
    expect(res.status).toBe(404);
    expect(codeOf(res.body)).toBe('not_found');
  });

  it('answers 400 for an id that is not one', async () => {
    expect((await unitRoles('not-an-id')).status).toBe(400);
  });
});
