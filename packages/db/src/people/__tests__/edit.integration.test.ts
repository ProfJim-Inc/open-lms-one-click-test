import { eq } from 'drizzle-orm';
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
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { createPerson, updatePerson } from '../edit.js';
import { type PeopleActor } from '../types.js';

let t: OpenTestDb;
let org: string;
let admin: PeopleActor;
const rules = policy('people');

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  admin = await seedActor(t.db, org, 'admin');
});

afterAll(async () => {
  await t.close();
});

const peopleWithEmail = (email: string) =>
  t.db.select().from(schema.users).where(eq(schema.users.email, email));

describe('createPerson', () => {
  const create = (email: string, by = admin) =>
    createPerson(t.db, by, rules, { email, displayName: 'New Person' });

  it('adds a person who has not signed in yet, by hand, in the actor organisation', async () => {
    const outcome = await create('new@example.test');

    expect(outcome).toMatchObject({
      ok: true,
      person: {
        email: 'new@example.test',
        displayName: 'New Person',
        status: 'invited',
        hasSignedIn: false,
        source: 'manual',
        roles: [],
      },
    });
    expect(await peopleWithEmail('new@example.test')).toMatchObject([{ organisationId: org }]);
  });

  it('stores the email in lower case', async () => {
    const outcome = await create('Mixed.Case@Example.TEST');
    expect(outcome).toMatchObject({ ok: true, person: { email: 'mixed.case@example.test' } });
  });

  it('records who added the person, in which request, and no more than that', async () => {
    const outcome = await create('audited@example.test');
    const id = outcome.ok ? outcome.person.id : '';

    expect(await auditAbout(t.db, id)).toEqual([
      {
        action: 'person.created',
        actorType: 'person',
        actorId: admin.id,
        organisationId: org,
        details: {},
        requestId: admin.requestId,
      },
    ]);
  });

  it.each(['taken@example.test', 'TAKEN@example.test'])(
    'refuses %s when the organisation already has that email',
    async (email) => {
      const owner = await seedOrganisation(t.db);
      const by = await seedActor(t.db, owner, 'admin');
      await seedPerson(t.db, owner, { email: 'taken@example.test' });

      expect(await create(email, by)).toEqual({ ok: false, refused: 'email_taken' });
      const there = await peopleWithEmail('taken@example.test');
      expect(there.filter((person) => person.organisationId === owner)).toHaveLength(1);
    },
  );

  it('allows an email another organisation already has', async () => {
    await seedPerson(t.db, await seedOrganisation(t.db), { email: 'shared@example.test' });
    expect(await create('shared@example.test')).toMatchObject({ ok: true });
  });

  it('refuses an actor who has been deactivated since the request started', async () => {
    const gone = await seedActor(t.db, org, 'admin');
    await t.db
      .update(schema.users)
      .set({ status: 'deactivated', deactivatedAt: new Date() })
      .where(eq(schema.users.id, gone.id));

    expect(await create('by-gone@example.test', gone)).toEqual({
      ok: false,
      refused: 'not_allowed',
    });
    expect(await peopleWithEmail('by-gone@example.test')).toEqual([]);
  });

  it('refuses an actor who no longer holds what adding people needs', async () => {
    const demoted = await seedActor(t.db, org, 'author');
    expect(await create('by-author@example.test', demoted)).toEqual({
      ok: false,
      refused: 'not_allowed',
    });
    expect(await peopleWithEmail('by-author@example.test')).toEqual([]);
  });
});

describe('updatePerson', () => {
  const invited = (overrides = {}) =>
    seedPerson(t.db, org, { displayName: 'Before', ...overrides });

  it('changes the display name and records which field changed', async () => {
    const id = await invited();

    const outcome = await updatePerson(t.db, admin, rules, id, { displayName: 'After' });

    expect(outcome).toMatchObject({ ok: true, person: { id, displayName: 'After' } });
    expect(await auditAbout(t.db, id)).toMatchObject([
      { action: 'person.updated', actorId: admin.id, details: { changed: ['displayName'] } },
    ]);
  });

  it('changes the email of a person who has never signed in, in lower case', async () => {
    const id = await invited({ email: 'typo@example.test' });

    const outcome = await updatePerson(t.db, admin, rules, id, { email: 'Right@Example.test' });

    expect(outcome).toMatchObject({ ok: true, person: { email: 'right@example.test' } });
  });

  it('records that the email changed without recording either address', async () => {
    const id = await invited({ email: 'old-address@example.test' });
    await updatePerson(t.db, admin, rules, id, { email: 'new-address@example.test' });

    const events = await auditAbout(t.db, id);

    expect(events).toMatchObject([{ details: { changed: ['email'] } }]);
    expect(JSON.stringify(events)).not.toContain('address@');
  });

  it('records both fields when both change', async () => {
    const id = await invited();
    await updatePerson(t.db, admin, rules, id, {
      displayName: 'Both',
      email: 'both-changed@example.test',
    });
    expect(await auditAbout(t.db, id)).toMatchObject([
      { details: { changed: ['displayName', 'email'] } },
    ]);
  });

  it('changes and records nothing when the values are the ones already stored', async () => {
    const id = await invited({ email: 'same@example.test' });
    const before = await personRow(t.db, id);

    const outcome = await updatePerson(t.db, admin, rules, id, {
      displayName: 'Before',
      email: 'SAME@example.test',
    });

    expect(outcome).toMatchObject({ ok: true, person: { id } });
    expect(await personRow(t.db, id)).toEqual(before);
    expect(await auditAbout(t.db, id)).toEqual([]);
  });

  it('refuses a new email once the person has signed in', async () => {
    const id = await seedSignedIn(t.db, org, { email: 'signed-in@example.test' });

    const outcome = await updatePerson(t.db, admin, rules, id, { email: 'other@example.test' });

    expect(outcome).toEqual({ ok: false, refused: 'email_fixed' });
    expect(await personRow(t.db, id)).toMatchObject({ email: 'signed-in@example.test' });
  });

  it('still changes the name of a person who has signed in', async () => {
    const id = await seedSignedIn(t.db, org, { email: 'named@example.test' });
    const outcome = await updatePerson(t.db, admin, rules, id, {
      displayName: 'Renamed',
      email: 'named@example.test',
    });
    expect(outcome).toMatchObject({ ok: true, person: { displayName: 'Renamed' } });
  });

  it('refuses an email someone else in the organisation has, and changes nothing', async () => {
    await seedPerson(t.db, org, { email: 'held@example.test' });
    const id = await invited({ email: 'mine@example.test' });

    const outcome = await updatePerson(t.db, admin, rules, id, {
      displayName: 'Half done',
      email: 'Held@example.test',
    });

    expect(outcome).toEqual({ ok: false, refused: 'email_taken' });
    expect(await personRow(t.db, id)).toMatchObject({
      email: 'mine@example.test',
      displayName: 'Before',
    });
    expect(await auditAbout(t.db, id)).toEqual([]);
  });

  it('finds nobody for an id in another organisation, and changes nothing there', async () => {
    const elsewhere = await seedPerson(t.db, await seedOrganisation(t.db), {
      displayName: 'Theirs',
    });

    const outcome = await updatePerson(t.db, admin, rules, elsewhere, { displayName: 'Mine now' });

    expect(outcome).toEqual({ ok: false, refused: 'not_found' });
    expect(await personRow(t.db, elsewhere)).toMatchObject({ displayName: 'Theirs' });
    expect(await auditAbout(t.db, elsewhere)).toEqual([]);
  });

  it('refuses to change a person who may do more than the actor', async () => {
    const itAdmin = await invited({ email: 'it-admin-invite@example.test' });
    await giveRoleRow(t.db, org, itAdmin, 'it_admin', { source: 'bootstrap' });

    const outcome = await updatePerson(t.db, admin, rules, itAdmin, {
      email: 'attacker@example.test',
    });

    expect(outcome).toEqual({ ok: false, refused: 'above_actor' });
    expect(await personRow(t.db, itAdmin)).toMatchObject({ email: 'it-admin-invite@example.test' });
  });

  it('lets a person with the same roles be changed', async () => {
    const peer = await invited();
    await giveRoleRow(t.db, org, peer, 'admin');
    expect(await updatePerson(t.db, admin, rules, peer, { displayName: 'Peer' })).toMatchObject({
      ok: true,
    });
  });

  it('refuses an actor who lost the role since the request started', async () => {
    const demoted = await seedActor(t.db, org, 'admin');
    await t.db.delete(schema.roleAssignments).where(eq(schema.roleAssignments.userId, demoted.id));
    const id = await invited();

    const outcome = await updatePerson(t.db, demoted, rules, id, { displayName: 'Too late' });

    expect(outcome).toEqual({ ok: false, refused: 'not_allowed' });
    expect(await personRow(t.db, id)).toMatchObject({ displayName: 'Before' });
  });

  it('refuses an actor from another organisation even with the right id', async () => {
    const outsider = await seedActor(t.db, await seedOrganisation(t.db), 'it_admin');
    const id = await invited();

    const outcome = await updatePerson(t.db, outsider, rules, id, { displayName: 'Reached' });

    expect(outcome).toEqual({ ok: false, refused: 'not_found' });
    expect(await personRow(t.db, id)).toMatchObject({ displayName: 'Before' });
  });
});
