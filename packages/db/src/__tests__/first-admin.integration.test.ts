import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from './test-db.js';
import { bootstrapFirstAdmin } from '../first-admin.js';
import * as schema from '../schema.js';
import { findPersonBySubject, linkPersonToSubject } from '../sign-in.js';

describe('bootstrapFirstAdmin', () => {
  let t: OpenTestDb;
  const first = { email: 'Owner@Example.test', organisationName: 'Acme', role: 'it_admin' };
  const gone = { status: 'deactivated' as const, deactivatedAt: new Date() };

  beforeEach(async () => {
    t = await openTestDb();
  });

  afterEach(async () => {
    await t.close();
  });

  const everything = async () => ({
    organisations: await t.db.select().from(schema.organisations),
    people: await t.db.select().from(schema.users),
    roles: await t.db.select().from(schema.roleAssignments),
  });
  const holders = async () => {
    const { people, roles } = await everything();
    return roles.map((r) => people.find((p) => p.id === r.userId)?.email);
  };
  const signIn = (email: string, subject = `sub-${email}`) =>
    linkPersonToSubject(t.db, { subject, email });

  it('on an empty database creates the organisation and invites the first admin', async () => {
    expect(await bootstrapFirstAdmin(t.db, first)).toBe('granted');

    const { organisations, people, roles } = await everything();
    expect(organisations).toMatchObject([{ name: 'Acme' }]);
    expect(await t.db.select().from(schema.organisationSetups)).toEqual([]);
    expect(people).toMatchObject([
      {
        organisationId: organisations[0].id,
        email: 'owner@example.test',
        status: 'invited',
        externalId: null,
        source: 'bootstrap',
      },
    ]);
    expect(roles).toMatchObject([
      {
        organisationId: organisations[0].id,
        userId: people[0].id,
        role: 'it_admin',
        orgUnitId: null,
        source: 'bootstrap',
      },
    ]);
  });

  it('changes nothing when it runs again with the same email', async () => {
    await bootstrapFirstAdmin(t.db, first);
    const before = await everything();
    await bootstrapFirstAdmin(t.db, first);
    expect(await everything()).toEqual(before);
  });

  it('replaces a mistyped address when it is corrected before anyone has signed in', async () => {
    await bootstrapFirstAdmin(t.db, { ...first, email: 'typo@example.test' });
    await bootstrapFirstAdmin(t.db, first);

    const { organisations, people } = await everything();
    expect(people.map((p) => p.email)).toEqual(['owner@example.test']);
    expect(await holders()).toEqual(['owner@example.test']);
    expect(organisations).toHaveLength(1);
  });

  it('takes the role back from, but keeps, a person it did not create', async () => {
    const organisationId = await seedOrganisation(t.db);
    await seedPerson(t.db, organisationId, { email: 'colleague@example.test' });
    await bootstrapFirstAdmin(t.db, { ...first, email: 'colleague@example.test' });
    await bootstrapFirstAdmin(t.db, first);

    const { people } = await everything();
    expect(people.map((p) => p.email).sort()).toEqual([
      'colleague@example.test',
      'owner@example.test',
    ]);
    expect(await holders()).toEqual(['owner@example.test']);
  });

  it('does nothing once an IT admin has signed in', async () => {
    await bootstrapFirstAdmin(t.db, first);
    await signIn('owner@example.test');
    const before = await everything();

    const result = await bootstrapFirstAdmin(t.db, { ...first, email: 'other@example.test' });

    expect(result).toBe('ignored');
    expect(await everything()).toEqual(before);
  });

  it('runs again when the only IT admin who signed in was deactivated', async () => {
    await bootstrapFirstAdmin(t.db, first);
    await signIn('owner@example.test');
    await t.db.update(schema.users).set(gone);

    const result = await bootstrapFirstAdmin(t.db, { ...first, email: 'next@example.test' });

    expect(result).toBe('granted');
    expect(await holders()).toEqual(['next@example.test']);
    const { people } = await everything();
    expect(people.map((p) => p.email).sort()).toEqual(['next@example.test', 'owner@example.test']);
  });

  it('uses the organisation that is already there', async () => {
    const organisationId = await seedOrganisation(t.db);
    await bootstrapFirstAdmin(t.db, first);

    const { organisations, people } = await everything();
    expect(organisations).toHaveLength(1);
    expect(people).toMatchObject([{ organisationId }]);
  });

  it('gives the role to a person who was already added, without a second copy', async () => {
    const organisationId = await seedOrganisation(t.db);
    const id = await seedPerson(t.db, organisationId, { email: 'owner@example.test' });
    await bootstrapFirstAdmin(t.db, first);

    const { people, roles } = await everything();
    expect(people).toHaveLength(1);
    expect(roles).toMatchObject([{ userId: id, role: 'it_admin' }]);
  });

  it('gives the role where the person already is, even in a later organisation', async () => {
    await seedOrganisation(t.db);
    const second = await seedOrganisation(t.db);
    const id = await seedPerson(t.db, second, { email: 'owner@example.test' });

    expect(await bootstrapFirstAdmin(t.db, first)).toBe('granted');

    const { people, roles } = await everything();
    expect(people).toHaveLength(1);
    expect(roles).toMatchObject([{ userId: id, organisationId: second }]);
    await signIn('owner@example.test', 'sub-owner');
    expect(await findPersonBySubject(t.db, 'sub-owner')).toMatchObject({ roles: ['it_admin'] });
  });

  it('gives the role to a person who has already signed in', async () => {
    const organisationId = await seedOrganisation(t.db);
    await seedPerson(t.db, organisationId, {
      email: 'owner@example.test',
      externalId: 'sub-owner',
      status: 'active',
    });

    await bootstrapFirstAdmin(t.db, first);

    expect(await findPersonBySubject(t.db, 'sub-owner')).toMatchObject({ roles: ['it_admin'] });
  });

  it('changes nothing and says so when the person named is deactivated', async () => {
    const organisationId = await seedOrganisation(t.db);
    await seedPerson(t.db, organisationId, { email: 'owner@example.test', ...gone });
    const before = await everything();

    expect(await bootstrapFirstAdmin(t.db, first)).toBe('deactivated');

    expect(await everything()).toEqual(before);
  });

  it('changes nothing and says so when two people have the address', async () => {
    await seedPerson(t.db, await seedOrganisation(t.db), { email: 'owner@example.test' });
    await seedPerson(t.db, await seedOrganisation(t.db), { email: 'owner@example.test' });
    const before = await everything();

    expect(await bootstrapFirstAdmin(t.db, first)).toBe('ambiguous');

    expect(await everything()).toEqual(before);
  });

  it('leaves roles given by hand alone', async () => {
    const organisationId = await seedOrganisation(t.db);
    const userId = await seedPerson(t.db, organisationId, { email: 'manual@example.test' });
    await t.db.insert(schema.roleAssignments).values({ organisationId, userId, role: 'it_admin' });
    await bootstrapFirstAdmin(t.db, first);

    expect((await holders()).sort()).toEqual(['manual@example.test', 'owner@example.test']);
  });

  it('lets that admin in at their first sign-in', async () => {
    await bootstrapFirstAdmin(t.db, first);
    await signIn('owner@example.test', 'sub-owner');
    expect(await findPersonBySubject(t.db, 'sub-owner')).toMatchObject({
      status: 'active',
      roles: ['it_admin'],
    });
  });
});
