import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, Person } from '@open-lms/contracts';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { type Principal } from '../../auth/principal.js';
import {
  as,
  auditAbout,
  giveRoleRow,
  personRow,
  roleRows,
  seedPrincipal,
  seedSignedIn,
} from '../../__tests__/people.js';

let t: OpenTestDb;
let org: string;
let admin: Principal;
let itAdmin: Principal;
let manager: Principal;
let creator: Principal;
let learner: Principal;
let stranger: string;
const gone = { status: 'deactivated' as const, deactivatedAt: new Date('2026-01-02T03:04:05Z') };

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  admin = await seedPrincipal(t, org, 'admin');
  itAdmin = await seedPrincipal(t, org, 'it_admin');
  manager = await seedPrincipal(t, org, 'manager');
  creator = await seedPrincipal(t, org, 'author');
  learner = await seedPrincipal(t, org);
  const other = await seedOrganisation(t.db);
  stranger = await seedSignedIn(t, other);
  await giveRoleRow(t, other, stranger, 'author');
});

afterAll(async () => {
  await t.close();
});

const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;
const post = (path: string, by = admin) => as(t, by).post(path);

describe('POST /people/:id/deactivate', () => {
  it('deactivates the person and records it under the id of the request', async () => {
    const id = await seedSignedIn(t, org);

    const res = await post(`/people/${id}/deactivate`);

    expect(res.status).toBe(200);
    expect(Person.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({ id, status: 'deactivated' });
    expect(res.body.deactivatedAt).not.toBeNull();
    expect(await auditAbout(t, id)).toEqual([
      {
        action: 'person.deactivated',
        actorType: 'person',
        actorId: admin.id,
        details: {},
        requestId: res.headers['x-request-id'],
      },
    ]);
  });

  it('answers the same and records nothing more when done twice', async () => {
    const id = await seedPerson(t.db, org);
    const first = await post(`/people/${id}/deactivate`);

    const second = await post(`/people/${id}/deactivate`);

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(await auditAbout(t, id)).toHaveLength(1);
  });

  it.each([
    ['as it is stored', (id: string) => id],
    ['in upper case', (id: string) => id.toUpperCase()],
  ])('refuses the caller deactivating themselves, with their id %s', async (_how, spell) => {
    const res = await post(`/people/${spell(admin.id)}/deactivate`);
    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
    expect(await personRow(t, admin.id)).toMatchObject({ status: 'active' });
  });

  it('answers 404 for an id in another organisation and leaves them active', async () => {
    const res = await post(`/people/${stranger}/deactivate`);
    expect(res.status).toBe(404);
    expect(await personRow(t, stranger)).toMatchObject({ status: 'active' });
    expect(await auditAbout(t, stranger)).toEqual([]);
  });

  it('refuses an admin deactivating an IT admin', async () => {
    const res = await post(`/people/${itAdmin.id}/deactivate`);
    expect(res.status).toBe(403);
    expect(await personRow(t, itAdmin.id)).toMatchObject({ status: 'active' });
  });

  it('lets an IT admin deactivate another IT admin', async () => {
    const second = await seedPrincipal(t, org, 'it_admin');
    const res = await post(`/people/${second.id}/deactivate`, itAdmin);
    expect(res.status).toBe(200);
  });

  it('is refused to someone who may only read people', async () => {
    const id = await seedPerson(t.db, org);
    expect((await post(`/people/${id}/deactivate`, manager)).status).toBe(403);
    expect(await personRow(t, id)).toMatchObject({ status: 'invited' });
  });

  it('answers 400 for an id that is not a uuid', async () => {
    expect((await post('/people/everyone/deactivate')).status).toBe(400);
  });
});

describe('POST /people/:id/reactivate', () => {
  it('makes a person who had signed in active again and records it', async () => {
    const id = await seedPerson(t.db, org, { ...gone, externalId: 'subject-back' });

    const res = await post(`/people/${id}/reactivate`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, status: 'active', deactivatedAt: null });
    expect(await auditAbout(t, id)).toEqual([
      {
        action: 'person.reactivated',
        actorType: 'person',
        actorId: admin.id,
        details: { status: 'active' },
        requestId: res.headers['x-request-id'],
      },
    ]);
  });

  it('makes a person who never signed in invited again', async () => {
    const id = await seedPerson(t.db, org, gone);
    const res = await post(`/people/${id}/reactivate`);
    expect(res.body).toMatchObject({ status: 'invited', deactivatedAt: null });
  });

  it('changes and records nothing for a person who is not deactivated', async () => {
    const id = await seedPerson(t.db, org);
    const res = await post(`/people/${id}/reactivate`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'invited' });
    expect(await auditAbout(t, id)).toEqual([]);
  });

  it('answers 404 for an id in another organisation', async () => {
    const elsewhere = await seedPerson(t.db, await seedOrganisation(t.db), gone);
    const res = await post(`/people/${elsewhere}/reactivate`);
    expect(res.status).toBe(404);
    expect(await personRow(t, elsewhere)).toMatchObject({ status: 'deactivated' });
  });

  it('refuses an admin bringing back an IT admin', async () => {
    const id = await seedPerson(t.db, org, { ...gone, externalId: 'subject-it-back' });
    await giveRoleRow(t, org, id, 'it_admin');
    const res = await post(`/people/${id}/reactivate`);
    expect(res.status).toBe(403);
    expect(await personRow(t, id)).toMatchObject({ status: 'deactivated' });
  });

  it('is refused to someone who may only read people', async () => {
    const id = await seedPerson(t.db, org, gone);
    expect((await post(`/people/${id}/reactivate`, manager)).status).toBe(403);
  });
});

describe('PUT /people/:id/roles/:role', () => {
  const give = (id: string, role: string, by = admin) =>
    as(t, by).put(`/people/${id}/roles/${role}`);

  it('gives the role over the whole organisation and records it', async () => {
    const id = await seedPerson(t.db, org);

    const res = await give(id, 'author');

    expect(res.status).toBe(200);
    expect(Person.parse(res.body)).toEqual(res.body);
    expect(res.body.roles).toEqual([{ role: 'author', sources: ['manual'] }]);
    expect(await auditAbout(t, id)).toEqual([
      {
        action: 'role.given',
        actorType: 'person',
        actorId: admin.id,
        details: { role: 'author' },
        requestId: res.headers['x-request-id'],
      },
    ]);
  });

  it('answers the same and records nothing more when given twice', async () => {
    const id = await seedPerson(t.db, org);
    await give(id, 'manager');
    const again = await give(id, 'manager');
    expect(again.status).toBe(200);
    expect(await roleRows(t, id)).toHaveLength(1);
    expect(await auditAbout(t, id)).toHaveLength(1);
  });

  it.each(['superuser', 'learner', 'IT_ADMIN'])(
    'answers 400 for the role %s, which is not in the list',
    async (role) => {
      const id = await seedPerson(t.db, org);
      const res = await give(id, role, itAdmin);
      expect(res.status).toBe(400);
      expect(ErrorBody.parse(res.body).error.details).toMatchObject([{ path: 'params.role' }]);
      expect(await roleRows(t, id)).toEqual([]);
    },
  );

  it('refuses an admin giving the IT admin role', async () => {
    const id = await seedPerson(t.db, org);
    const res = await give(id, 'it_admin');
    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
    expect(await roleRows(t, id)).toEqual([]);
  });

  it('refuses an admin giving themselves the IT admin role', async () => {
    expect((await give(admin.id, 'it_admin')).status).toBe(403);
    expect(await roleRows(t, admin.id)).toEqual([{ role: 'admin', source: 'manual' }]);
  });

  it('lets an IT admin give the IT admin role', async () => {
    const id = await seedPerson(t.db, org);
    const res = await give(id, 'it_admin', itAdmin);
    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual([{ role: 'it_admin', sources: ['manual'] }]);
  });

  it('answers 404 for an id in another organisation and gives nothing there', async () => {
    const res = await give(stranger, 'manager');
    expect(res.status).toBe(404);
    expect(await roleRows(t, stranger)).toEqual([{ role: 'author', source: 'manual' }]);
  });

  it('is refused to someone who may not manage roles', async () => {
    const id = await seedPerson(t.db, org);
    expect((await give(id, 'author', manager)).status).toBe(403);
    expect(await roleRows(t, id)).toEqual([]);
  });

  it.each([
    ['an IT admin', () => itAdmin, 409],
    ['an admin', () => admin, 409],
    ['a manager', () => manager, 403],
    ['a creator', () => creator, 403],
    ['a learner', () => learner, 403],
  ])('gives a deactivated person nothing when %s asks', async (_who, by, status) => {
    const id = await seedPerson(t.db, org, gone);

    const res = await give(id, 'author', by());

    expect(res.status).toBe(status);
    expect(await roleRows(t, id)).toEqual([]);
    expect(await auditAbout(t, id)).toEqual([]);
  });

  it('says why in the words the team-manager route uses', async () => {
    const id = await seedPerson(t.db, org, gone);

    const res = await give(id, 'manager');

    expect(ErrorBody.parse(res.body).error).toMatchObject({
      code: 'conflict',
      message: 'This person is deactivated',
    });
  });
});

describe('DELETE /people/:id/roles/:role', () => {
  const remove = (id: string, role: string, by = admin) =>
    as(t, by).delete(`/people/${id}/roles/${role}`);

  it('removes the role given by hand and records it', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t, org, id, 'author');

    const res = await remove(id, 'author');

    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual([]);
    expect(await auditAbout(t, id)).toEqual([
      {
        action: 'role.removed',
        actorType: 'person',
        actorId: admin.id,
        details: { role: 'author' },
        requestId: res.headers['x-request-id'],
      },
    ]);
  });

  it('answers 200 with the role still listed when a sync also gave it', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t, org, id, 'author');
    await giveRoleRow(t, org, id, 'author', 'scim');

    const res = await remove(id, 'author');

    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual([{ role: 'author', sources: ['scim'] }]);
    expect(await roleRows(t, id)).toEqual([{ role: 'author', source: 'scim' }]);
  });

  it('changes and records nothing when there is no role given by hand to remove', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t, org, id, 'author', 'bootstrap');
    const res = await remove(id, 'author');
    expect(res.status).toBe(200);
    expect(await roleRows(t, id)).toEqual([{ role: 'author', source: 'bootstrap' }]);
    expect(await auditAbout(t, id)).toEqual([]);
  });

  it('answers 400 for a role that is not in the list', async () => {
    const id = await seedPerson(t.db, org);
    expect((await remove(id, 'superuser')).status).toBe(400);
  });

  it.each([
    ['an IT admin', () => itAdmin, 200, []],
    ['an admin', () => admin, 200, []],
    ['a manager', () => manager, 403, [{ role: 'author', source: 'manual' }]],
    ['a creator', () => creator, 403, [{ role: 'author', source: 'manual' }]],
    ['a learner', () => learner, 403, [{ role: 'author', source: 'manual' }]],
  ])('takes a role from a deactivated person only when %s asks', async (_who, by, status, left) => {
    const id = await seedPerson(t.db, org, gone);
    await giveRoleRow(t, org, id, 'author');

    const res = await remove(id, 'author', by());

    expect(res.status).toBe(status);
    expect(await roleRows(t, id)).toEqual(left);
  });

  it('refuses an admin removing the IT admin role from someone', async () => {
    const res = await remove(itAdmin.id, 'it_admin');
    expect(res.status).toBe(403);
    expect(await roleRows(t, itAdmin.id)).toEqual([{ role: 'it_admin', source: 'manual' }]);
  });

  it('refuses the caller removing their own last role that manages roles', async () => {
    const res = await remove(admin.id, 'admin');
    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
    expect(await roleRows(t, admin.id)).toEqual([{ role: 'admin', source: 'manual' }]);
  });

  it('answers 409 when the last active IT admin would lose the IT admin role', async () => {
    const solo = await seedOrganisation(t.db);
    const only = await seedPrincipal(t, solo, 'it_admin', 'admin');

    const res = await remove(only.id, 'it_admin', only);

    expect(res.status).toBe(409);
    expect(codeOf(res.body)).toBe('conflict');
    expect(await roleRows(t, only.id)).toHaveLength(2);
  });

  it('lets an IT admin drop the IT admin role while another active IT admin remains', async () => {
    const pair = await seedOrganisation(t.db);
    const first = await seedPrincipal(t, pair, 'it_admin', 'admin');
    await seedPrincipal(t, pair, 'it_admin');
    expect((await remove(first.id, 'it_admin', first)).status).toBe(200);
  });

  it('answers 404 for an id in another organisation and removes nothing there', async () => {
    const res = await remove(stranger, 'author');
    expect(res.status).toBe(404);
    expect(await roleRows(t, stranger)).toEqual([{ role: 'author', source: 'manual' }]);
  });

  it('is refused to someone who may not manage roles', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t, org, id, 'author');
    expect((await remove(id, 'author', manager)).status).toBe(403);
    expect(await roleRows(t, id)).toHaveLength(1);
  });
});
