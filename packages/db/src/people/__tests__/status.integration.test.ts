import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditAbout,
  giveRoleRow,
  personRow,
  policy,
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
import { deactivatePerson, reactivatePerson } from '../status.js';
import { type PeopleActor, type PeoplePolicy } from '../types.js';

let t: OpenTestDb;
let org: string;
let admin: PeopleActor;
const rules = policy('people');
// What the database must hold to on its own, whatever the role policy lets through.
const anyoneMayManage: PeoplePolicy = { ...rules, mayManage: () => true };
const gone = { status: 'deactivated' as const, deactivatedAt: new Date('2026-01-02T03:04:05Z') };

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  admin = await seedActor(t.db, org, 'admin');
});

afterAll(async () => {
  await t.close();
});

describe('deactivatePerson', () => {
  it('deactivates the person, with the time it happened', async () => {
    const id = await seedSignedIn(t.db, org);

    const outcome = await deactivatePerson(t.db, admin, rules, id);

    expect(outcome).toMatchObject({ ok: true, person: { id, status: 'deactivated' } });
    const row = await personRow(t.db, id);
    expect(row.status).toBe('deactivated');
    expect(Date.now() - (row.deactivatedAt?.getTime() ?? 0)).toBeLessThan(60_000);
  });

  it('records who deactivated whom', async () => {
    const id = await seedPerson(t.db, org);
    await deactivatePerson(t.db, admin, rules, id);
    expect(await auditAbout(t.db, id)).toEqual([
      {
        action: 'person.deactivated',
        actorType: 'person',
        actorId: admin.id,
        organisationId: org,
        details: {},
        requestId: admin.requestId,
      },
    ]);
  });

  it('leaves an already deactivated person as they are and records nothing', async () => {
    const id = await seedPerson(t.db, org, gone);

    const outcome = await deactivatePerson(t.db, admin, rules, id);

    expect(outcome).toMatchObject({ ok: true, person: { status: 'deactivated' } });
    expect((await personRow(t.db, id)).deactivatedAt).toEqual(gone.deactivatedAt);
    expect(await auditAbout(t.db, id)).toEqual([]);
  });

  it.each([
    ['as it is stored', (id: string) => id],
    ['in upper case', (id: string) => id.toUpperCase()],
  ])('refuses the actor deactivating themselves, with their id %s', async (_how, spell) => {
    const outcome = await deactivatePerson(t.db, admin, rules, spell(admin.id));
    expect(outcome).toEqual({ ok: false, refused: 'self' });
    expect(await personRow(t.db, admin.id)).toMatchObject({ status: 'active' });
  });

  it('finds nobody for an id in another organisation, and leaves them active', async () => {
    const elsewhere = await seedSignedIn(t.db, await seedOrganisation(t.db));
    expect(await deactivatePerson(t.db, admin, rules, elsewhere)).toEqual({
      ok: false,
      refused: 'not_found',
    });
    expect(await personRow(t.db, elsewhere)).toMatchObject({ status: 'active' });
  });

  it('refuses to deactivate a person who may do more than the actor', async () => {
    const itAdmin = await seedSignedIn(t.db, org);
    await giveRoleRow(t.db, org, itAdmin, 'it_admin');
    await giveRoleRow(t.db, org, await seedSignedIn(t.db, org), 'it_admin');

    expect(await deactivatePerson(t.db, admin, rules, itAdmin)).toEqual({
      ok: false,
      refused: 'above_actor',
    });
    expect(await personRow(t.db, itAdmin)).toMatchObject({ status: 'active' });
  });
});

describe('the last active IT admin', () => {
  let solo: string;
  let only: string;
  let actor: PeopleActor;

  // A fresh organisation each time: one active IT admin and an admin who is not one.
  const organisationWithOneItAdmin = async () => {
    solo = await seedOrganisation(t.db);
    only = await seedSignedIn(t.db, solo);
    await giveRoleRow(t.db, solo, only, 'it_admin');
    actor = await seedActor(t.db, solo, 'admin');
  };
  const deactivateOnly = () => deactivatePerson(t.db, actor, anyoneMayManage, only);

  it('cannot be deactivated', async () => {
    await organisationWithOneItAdmin();
    expect(await deactivateOnly()).toEqual({ ok: false, refused: 'last_holder' });
    expect(await personRow(t.db, only)).toMatchObject({ status: 'active' });
    expect(await auditAbout(t.db, only)).toEqual([]);
  });

  it('can be deactivated once another active IT admin exists', async () => {
    await organisationWithOneItAdmin();
    await giveRoleRow(t.db, solo, await seedSignedIn(t.db, solo), 'it_admin', { source: 'scim' });
    expect(await deactivateOnly()).toMatchObject({ ok: true });
  });

  it.each([
    ['has never signed in', () => seedPerson(t.db, solo)],
    ['is marked active but has no sign-in id', () => seedPerson(t.db, solo, { status: 'active' })],
    ['is deactivated', () => seedPerson(t.db, solo, { ...gone, externalId: 'sub-gone-admin' })],
    ['is in another organisation', async () => seedSignedIn(t.db, await seedOrganisation(t.db))],
  ])('is still the last when the other IT admin %s', async (_what, seedOther) => {
    await organisationWithOneItAdmin();
    const other = await seedOther();
    const { organisationId } = await personRow(t.db, other);
    await giveRoleRow(t.db, organisationId, other, 'it_admin');

    expect(await deactivateOnly()).toEqual({ ok: false, refused: 'last_holder' });
  });

  it('is still the last, as nobody can be IT admin of one unit only', async () => {
    await organisationWithOneItAdmin();
    const other = await seedSignedIn(t.db, solo);
    const overUnit = giveRoleRow(t.db, solo, other, 'it_admin', {
      orgUnitId: await seedUnit(t.db, solo),
    });

    await expect(overUnit).rejects.toThrow();
    expect(await deactivateOnly()).toEqual({ ok: false, refused: 'last_holder' });
  });

  it('does not stand in the way of deactivating an IT admin who never signed in', async () => {
    await organisationWithOneItAdmin();
    const invited = await seedPerson(t.db, solo);
    await giveRoleRow(t.db, solo, invited, 'it_admin');

    expect(await deactivatePerson(t.db, actor, anyoneMayManage, invited)).toMatchObject({
      ok: true,
    });
  });
});

describe('reactivatePerson', () => {
  it('makes a person who had signed in active again and clears the date', async () => {
    const id = await seedPerson(t.db, org, { ...gone, externalId: 'sub-back-1' });

    const outcome = await reactivatePerson(t.db, admin, rules, id);

    expect(outcome).toMatchObject({ ok: true, person: { status: 'active', deactivatedAt: null } });
    expect(await personRow(t.db, id)).toMatchObject({ status: 'active', deactivatedAt: null });
  });

  it('makes a person who never signed in invited again', async () => {
    const id = await seedPerson(t.db, org, gone);
    const outcome = await reactivatePerson(t.db, admin, rules, id);
    expect(outcome).toMatchObject({ ok: true, person: { status: 'invited', deactivatedAt: null } });
  });

  it('records who reactivated whom, and to which status', async () => {
    const id = await seedPerson(t.db, org, gone);
    await reactivatePerson(t.db, admin, rules, id);
    expect(await auditAbout(t.db, id)).toMatchObject([
      { action: 'person.reactivated', actorId: admin.id, details: { status: 'invited' } },
    ]);
  });

  it.each([
    ['invited', () => seedPerson(t.db, org)],
    ['active', () => seedSignedIn(t.db, org)],
  ])('leaves an %s person as they are and records nothing', async (status, seed) => {
    const id = await seed();
    const before = await personRow(t.db, id);

    expect(await reactivatePerson(t.db, admin, rules, id)).toMatchObject({
      ok: true,
      person: { status },
    });
    expect(await personRow(t.db, id)).toEqual(before);
    expect(await auditAbout(t.db, id)).toEqual([]);
  });

  it('finds nobody for an id in another organisation, and leaves them deactivated', async () => {
    const elsewhere = await seedPerson(t.db, await seedOrganisation(t.db), gone);
    expect(await reactivatePerson(t.db, admin, rules, elsewhere)).toEqual({
      ok: false,
      refused: 'not_found',
    });
    expect(await personRow(t.db, elsewhere)).toMatchObject({ status: 'deactivated' });
  });

  it('refuses to bring back a person who may do more than the actor', async () => {
    const itAdmin = await seedPerson(t.db, org, { ...gone, externalId: 'sub-back-it' });
    await giveRoleRow(t.db, org, itAdmin, 'it_admin');

    expect(await reactivatePerson(t.db, admin, rules, itAdmin)).toEqual({
      ok: false,
      refused: 'above_actor',
    });
    expect(await personRow(t.db, itAdmin)).toMatchObject({ status: 'deactivated' });
  });
});
