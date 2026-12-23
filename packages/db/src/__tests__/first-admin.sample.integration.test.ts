import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, type OpenTestDb } from './test-db.js';
import { bootstrapFirstAdmin } from '../first-admin.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from '../sample-data/ids.js';
import { loadSampleData } from '../sample-data/load.js';
import { emailOf } from '../sample-data/people.js';
import * as schema from '../schema.js';
import { linkPersonToSubject } from '../sign-in.js';

// The sample organisation is dated months back, so it is the oldest in any install it is loaded
// into, and its IT admin is one a developer signs in as.
describe('bootstrapFirstAdmin beside the sample organisation', () => {
  let t: OpenTestDb;
  const first = { email: 'owner@example.test', organisationName: 'Acme', role: 'it_admin' };
  const SAMPLE_IT_ADMIN = 'ada.alder@example.test';

  beforeEach(async () => {
    t = await openTestDb();
    await loadSampleData(t.db, { people: 50, today: new Date('2026-12-21T00:00:00Z') });
  });

  afterEach(async () => {
    await t.close();
  });

  const owner = async () => {
    const [person] = await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, first.email));
    return person;
  };

  it('puts the first admin in an organisation of their own, not in the sample', async () => {
    expect(await bootstrapFirstAdmin(t.db, first)).toBe('granted');

    const organisations = await t.db.select().from(schema.organisations);
    const made = organisations.find((organisation) => organisation.name === 'Acme');
    expect(organisations).toHaveLength(2);
    expect((await owner()).organisationId).toBe(made?.id);
    expect((await owner()).organisationId).not.toBe(SAMPLE_ORGANISATION_ID);
  });

  it('puts the first admin in the real organisation, though the sample is older', async () => {
    const real = await seedOrganisation(t.db);

    await bootstrapFirstAdmin(t.db, first);

    expect((await owner()).organisationId).toBe(real);
    expect(await t.db.select().from(schema.organisations)).toHaveLength(2);
  });

  it('still lets the first admin in after the sample IT admin has signed in', async () => {
    expect(await linkPersonToSubject(t.db, { subject: 'sub-ada', email: SAMPLE_IT_ADMIN })).toBe(
      true,
    );
    const [ada] = await t.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, sampleId('person', 0)));
    expect([ada.status, ada.externalId]).toEqual(['active', 'sub-ada']);

    expect(await bootstrapFirstAdmin(t.db, first)).toBe('granted');

    const roles = await t.db
      .select()
      .from(schema.roleAssignments)
      .where(eq(schema.roleAssignments.userId, (await owner()).id));
    expect(roles).toMatchObject([{ role: 'it_admin', orgUnitId: null }]);
  });

  it.each([SAMPLE_IT_ADMIN, 'Ada.Alder@Example.Test', emailOf(6)])(
    'refuses to make the sample person %s the first admin, and changes nothing',
    async (email) => {
      const before = await t.db.select().from(schema.roleAssignments);

      expect(await bootstrapFirstAdmin(t.db, { ...first, email })).toBe('sample');

      expect(await t.db.select().from(schema.roleAssignments)).toEqual(before);
      expect(await t.db.select().from(schema.organisations)).toHaveLength(1);
    },
  );

  it('is still switched off by a real IT admin who has signed in', async () => {
    await bootstrapFirstAdmin(t.db, first);
    await linkPersonToSubject(t.db, { subject: 'sub-owner', email: first.email });

    expect(await bootstrapFirstAdmin(t.db, { ...first, email: 'other@example.test' })).toBe(
      'ignored',
    );
  });
});
