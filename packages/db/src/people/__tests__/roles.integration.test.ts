import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditAbout,
  giveRoleRow,
  policy,
  roleRows,
  seedActor,
  seedSignedIn,
} from '../../__tests__/people.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { giveRole, removeRole } from '../roles.js';
import { type PeopleActor } from '../types.js';

let t: OpenTestDb;
let org: string;
let admin: PeopleActor;
let itAdmin: PeopleActor;
const rules = policy('roles');
const gone = { status: 'deactivated' as const, deactivatedAt: new Date('2026-01-02T03:04:05Z') };

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  admin = await seedActor(t.db, org, 'admin');
  itAdmin = await seedActor(t.db, org, 'it_admin');
});

afterAll(async () => {
  await t.close();
});

describe('giveRole', () => {
  it('gives the role over the whole organisation, by hand', async () => {
    const id = await seedPerson(t.db, org);

    const outcome = await giveRole(t.db, admin, rules, id, 'author');

    expect(outcome).toMatchObject({
      ok: true,
      person: { id, roles: [{ role: 'author', sources: ['manual'] }] },
    });
    expect(await roleRows(t.db, id)).toEqual([{ role: 'author', source: 'manual' }]);
  });

  it('records who gave which role to whom', async () => {
    const id = await seedPerson(t.db, org);
    await giveRole(t.db, admin, rules, id, 'manager');
    expect(await auditAbout(t.db, id)).toEqual([
      {
        action: 'role.given',
        actorType: 'person',
        actorId: admin.id,
        organisationId: org,
        details: { role: 'manager' },
        requestId: admin.requestId,
      },
    ]);
  });

  it('gives nothing when the record of it cannot be written', async () => {
    const id = await seedPerson(t.db, org);

    await expect(giveRole(t.db, admin, rules, id, 'Not A Role Name')).rejects.toThrow(/audit/);

    expect(await roleRows(t.db, id)).toEqual([]);
    expect(await auditAbout(t.db, id)).toEqual([]);
  });

  it('changes and records nothing when the person already holds it by hand', async () => {
    const id = await seedPerson(t.db, org);
    await giveRole(t.db, admin, rules, id, 'author');

    const again = await giveRole(t.db, admin, rules, id, 'author');

    expect(again).toMatchObject({ ok: true });
    expect(await roleRows(t.db, id)).toHaveLength(1);
    expect(await auditAbout(t.db, id)).toHaveLength(1);
  });

  it('adds its own row beside the same role given by a sync', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t.db, org, id, 'author', { source: 'scim' });

    const outcome = await giveRole(t.db, admin, rules, id, 'author');

    expect(outcome).toMatchObject({
      ok: true,
      person: { roles: [{ role: 'author', sources: ['manual', 'scim'] }] },
    });
  });

  it('refuses a role that carries more than the actor holds', async () => {
    const id = await seedPerson(t.db, org);
    expect(await giveRole(t.db, admin, rules, id, 'it_admin')).toEqual({
      ok: false,
      refused: 'role_above_actor',
    });
    expect(await roleRows(t.db, id)).toEqual([]);
  });

  it('refuses the actor giving themselves a role above their own', async () => {
    expect(await giveRole(t.db, admin, rules, admin.id, 'it_admin')).toEqual({
      ok: false,
      refused: 'role_above_actor',
    });
  });

  it('lets an IT admin give the IT admin role', async () => {
    const id = await seedPerson(t.db, org);
    expect(await giveRole(t.db, itAdmin, rules, id, 'it_admin')).toMatchObject({ ok: true });
  });

  it('refuses to change the roles of a person who may do more than the actor', async () => {
    expect(await giveRole(t.db, admin, rules, itAdmin.id, 'author')).toEqual({
      ok: false,
      refused: 'above_actor',
    });
    expect(await roleRows(t.db, itAdmin.id)).toEqual([{ role: 'it_admin', source: 'manual' }]);
  });

  // The rule is about the person, not the role or who asks: every pair that may give is refused.
  it.each([
    ['admin', 'admin'],
    ['admin', 'author'],
    ['admin', 'manager'],
    ['it_admin', 'it_admin'],
    ['it_admin', 'admin'],
    ['it_admin', 'author'],
    ['it_admin', 'manager'],
  ])('refuses an %s giving %s to a deactivated person, and gives nothing', async (by, role) => {
    const id = await seedPerson(t.db, org, gone);
    const actor = by === 'admin' ? admin : itAdmin;

    expect(await giveRole(t.db, actor, rules, id, role)).toEqual({
      ok: false,
      refused: 'deactivated',
    });
    expect(await roleRows(t.db, id)).toEqual([]);
    expect(await auditAbout(t.db, id)).toEqual([]);
  });

  it('says a role is above the actor before it says anything about the person', async () => {
    const id = await seedPerson(t.db, org, gone);
    expect(await giveRole(t.db, admin, rules, id, 'it_admin')).toEqual({
      ok: false,
      refused: 'role_above_actor',
    });
  });

  it('finds nobody for an id in another organisation, and gives nothing there', async () => {
    const elsewhere = await seedPerson(t.db, await seedOrganisation(t.db));
    expect(await giveRole(t.db, admin, rules, elsewhere, 'author')).toEqual({
      ok: false,
      refused: 'not_found',
    });
    expect(await roleRows(t.db, elsewhere)).toEqual([]);
  });
});

describe('removeRole', () => {
  it('removes the role given by hand and records it', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t.db, org, id, 'author');

    const outcome = await removeRole(t.db, admin, rules, id, 'author');

    expect(outcome).toMatchObject({ ok: true, person: { id, roles: [] } });
    expect(await roleRows(t.db, id)).toEqual([]);
    expect(await auditAbout(t.db, id)).toMatchObject([
      { action: 'role.removed', actorId: admin.id, details: { role: 'author' } },
    ]);
  });

  it('takes a role away from a deactivated person', async () => {
    const id = await seedPerson(t.db, org, gone);
    await giveRoleRow(t.db, org, id, 'author');

    const outcome = await removeRole(t.db, admin, rules, id, 'author');

    expect(outcome).toMatchObject({ ok: true, person: { id, status: 'deactivated', roles: [] } });
    expect(await roleRows(t.db, id)).toEqual([]);
  });

  it.each(['scim', 'bootstrap'])(
    'leaves the row a %s wrote, and answers with the role still held',
    async (source) => {
      const id = await seedPerson(t.db, org);
      await giveRoleRow(t.db, org, id, 'author', { source });
      await giveRoleRow(t.db, org, id, 'author');

      const outcome = await removeRole(t.db, admin, rules, id, 'author');

      expect(outcome).toMatchObject({
        ok: true,
        person: { roles: [{ role: 'author', sources: [source] }] },
      });
      expect(await roleRows(t.db, id)).toEqual([{ role: 'author', source }]);
    },
  );

  it('changes and records nothing when only another source gave the role', async () => {
    const id = await seedPerson(t.db, org);
    await giveRoleRow(t.db, org, id, 'author', { source: 'scim' });

    const outcome = await removeRole(t.db, admin, rules, id, 'author');

    expect(outcome).toMatchObject({
      ok: true,
      person: { roles: [{ role: 'author', sources: ['scim'] }] },
    });
    expect(await auditAbout(t.db, id)).toEqual([]);
  });

  it('changes and records nothing when the person does not hold the role', async () => {
    const id = await seedPerson(t.db, org);
    expect(await removeRole(t.db, admin, rules, id, 'author')).toMatchObject({ ok: true });
    expect(await auditAbout(t.db, id)).toEqual([]);
  });

  it('leaves the same role held over one unit', async () => {
    const id = await seedPerson(t.db, org);
    const orgUnitId = await seedUnit(t.db, org);
    await giveRoleRow(t.db, org, id, 'manager');
    await giveRoleRow(t.db, org, id, 'manager', { orgUnitId });

    await removeRole(t.db, admin, rules, id, 'manager');

    expect(await roleRows(t.db, id)).toEqual([{ role: 'manager', source: 'manual' }]);
    expect(await auditAbout(t.db, id)).toHaveLength(1);
  });

  // Asked before anything about the person: nobody can hold IT admin over one unit only, so the
  // person here holds nothing and could not be told apart by what they hold.
  it('refuses a role that carries more than the actor holds', async () => {
    const id = await seedPerson(t.db, org);
    expect(await removeRole(t.db, admin, rules, id, 'it_admin')).toEqual({
      ok: false,
      refused: 'role_above_actor',
    });
  });

  it('refuses to change the roles of a person who may do more than the actor', async () => {
    const target = await seedPerson(t.db, org);
    await giveRoleRow(t.db, org, target, 'it_admin');
    await giveRoleRow(t.db, org, target, 'author');

    expect(await removeRole(t.db, admin, rules, target, 'author')).toEqual({
      ok: false,
      refused: 'above_actor',
    });
    expect(await roleRows(t.db, target)).toHaveLength(2);
  });

  it('finds nobody for an id in another organisation, and removes nothing there', async () => {
    const other = await seedOrganisation(t.db);
    const elsewhere = await seedPerson(t.db, other);
    await giveRoleRow(t.db, other, elsewhere, 'author');

    expect(await removeRole(t.db, admin, rules, elsewhere, 'author')).toEqual({
      ok: false,
      refused: 'not_found',
    });
    expect(await roleRows(t.db, elsewhere)).toHaveLength(1);
  });
});

describe('removing a role from yourself', () => {
  it('is refused for your last role that manages roles', async () => {
    const me = await seedActor(t.db, org, 'admin');
    await giveRoleRow(t.db, org, me.id, 'author');

    expect(await removeRole(t.db, me, rules, me.id, 'admin')).toEqual({
      ok: false,
      refused: 'own_admin_role',
    });
    expect(await roleRows(t.db, me.id)).toHaveLength(2);
  });

  it('is refused with your id in upper case too', async () => {
    const me = await seedActor(t.db, org, 'admin');
    expect(await removeRole(t.db, me, rules, me.id.toUpperCase(), 'admin')).toEqual({
      ok: false,
      refused: 'own_admin_role',
    });
  });

  it('is allowed for a role that does not manage roles', async () => {
    const me = await seedActor(t.db, org, 'admin');
    await giveRoleRow(t.db, org, me.id, 'author');
    expect(await removeRole(t.db, me, rules, me.id, 'author')).toMatchObject({ ok: true });
  });

  it('is allowed while another role of yours still manages roles', async () => {
    const me = await seedActor(t.db, org, 'it_admin');
    await giveRoleRow(t.db, org, me.id, 'admin');
    expect(await removeRole(t.db, me, rules, me.id, 'admin')).toMatchObject({ ok: true });
  });

  it('is allowed while another source still gives you the role', async () => {
    const me = await seedActor(t.db, org, 'admin');
    await giveRoleRow(t.db, org, me.id, 'admin', { source: 'scim' });
    expect(await removeRole(t.db, me, rules, me.id, 'admin')).toMatchObject({
      ok: true,
      person: { roles: [{ role: 'admin', sources: ['scim'] }] },
    });
  });
});

describe('the IT admin role of the last active IT admin', () => {
  let solo: string;
  let only: PeopleActor;

  // A fresh organisation whose one active IT admin is also an admin, so only this rule stops them.
  const organisationWithOneItAdmin = async () => {
    solo = await seedOrganisation(t.db);
    only = await seedActor(t.db, solo, 'it_admin');
    await giveRoleRow(t.db, solo, only.id, 'admin');
  };
  const removeOwn = () => removeRole(t.db, only, rules, only.id, 'it_admin');

  it('cannot be removed', async () => {
    await organisationWithOneItAdmin();
    expect(await removeOwn()).toEqual({ ok: false, refused: 'last_holder' });
    expect(await roleRows(t.db, only.id)).toHaveLength(2);
    expect(await auditAbout(t.db, only.id)).toEqual([]);
  });

  it('can be removed once another active IT admin exists', async () => {
    await organisationWithOneItAdmin();
    await giveRoleRow(t.db, solo, await seedSignedIn(t.db, solo), 'it_admin');
    expect(await removeOwn()).toMatchObject({ ok: true });
  });

  it('cannot be removed while the other IT admin has never signed in', async () => {
    await organisationWithOneItAdmin();
    await giveRoleRow(t.db, solo, await seedPerson(t.db, solo), 'it_admin');
    expect(await removeOwn()).toEqual({ ok: false, refused: 'last_holder' });
  });

  it('can lose the row given by hand while the first-admin setup still gives the role', async () => {
    await organisationWithOneItAdmin();
    await giveRoleRow(t.db, solo, only.id, 'it_admin', { source: 'bootstrap' });

    expect(await removeOwn()).toMatchObject({
      ok: true,
      person: {
        roles: [
          { role: 'admin', sources: ['manual'] },
          { role: 'it_admin', sources: ['bootstrap'] },
        ],
      },
    });
  });

  it('does not stand in the way of removing it from an IT admin who never signed in', async () => {
    await organisationWithOneItAdmin();
    const invited = await seedPerson(t.db, solo);
    await giveRoleRow(t.db, solo, invited, 'it_admin');
    expect(await removeRole(t.db, only, rules, invited, 'it_admin')).toMatchObject({ ok: true });
  });
});
