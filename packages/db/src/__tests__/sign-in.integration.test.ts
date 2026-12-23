import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedPerson, seedUnit, type OpenTestDb } from './test-db.js';
import * as schema from '../schema.js';
import { findPersonBySubject, linkPersonToSubject, markSignedIn } from '../sign-in.js';

const subject = (): string => `sub-${crypto.randomUUID()}`;
const personById = async (t: OpenTestDb, id: string) => {
  const [row] = await t.db.select().from(schema.users).where(eq(schema.users.id, id));
  return row;
};

describe('with people in the database', () => {
  let t: OpenTestDb;
  let orgA: string;
  let orgB: string;

  beforeAll(async () => {
    t = await openTestDb();
    orgA = await seedOrganisation(t.db);
    orgB = await seedOrganisation(t.db);
  });

  afterAll(async () => {
    await t.close();
  });

  const give = (
    userId: string,
    role: string,
    extra: { orgUnitId?: string; source?: string } = {},
  ) => t.db.insert(schema.roleAssignments).values({ organisationId: orgA, userId, role, ...extra });

  describe('findPersonBySubject', () => {
    it('finds nobody for a subject no one has', async () => {
      expect(await findPersonBySubject(t.db, subject())).toBeUndefined();
    });

    it('returns the person with no roles when they hold none', async () => {
      const externalId = subject();
      const id = await seedPerson(t.db, orgA, { externalId, email: 'plain@example.test' });
      expect(await findPersonBySubject(t.db, externalId)).toEqual({
        id,
        organisationId: orgA,
        email: 'plain@example.test',
        displayName: null,
        status: 'invited',
        roles: [],
      });
    });

    it('returns organisation-wide roles once each, sorted, and leaves unit roles out', async () => {
      const externalId = subject();
      const id = await seedPerson(t.db, orgA, { externalId });
      const unit = await seedUnit(t.db, orgA);
      await give(id, 'manager');
      await give(id, 'admin');
      await give(id, 'admin', { source: 'sign-in-group' });
      await give(id, 'author', { orgUnitId: unit });

      const person = await findPersonBySubject(t.db, externalId);

      expect(person?.roles).toEqual(['admin', 'manager']);
    });

    it('does not mix in the roles of someone else', async () => {
      const [mine, theirs] = [subject(), subject()];
      await seedPerson(t.db, orgA, { externalId: mine });
      await give(await seedPerson(t.db, orgA, { externalId: theirs }), 'admin');
      expect((await findPersonBySubject(t.db, mine))?.roles).toEqual([]);
    });
  });

  describe('linkPersonToSubject', () => {
    it('links the one person added earlier with that email and makes them active', async () => {
      const id = await seedPerson(t.db, orgA, { email: 'first@example.test' });
      const externalId = subject();

      const linked = await linkPersonToSubject(t.db, {
        subject: externalId,
        email: 'first@example.test',
      });

      expect(linked).toBe(true);
      expect(await personById(t, id)).toMatchObject({ externalId, status: 'active' });
    });

    it('matches the email whatever its case in the token', async () => {
      const id = await seedPerson(t.db, orgA, { email: 'cased@example.test' });
      const externalId = subject();
      await linkPersonToSubject(t.db, { subject: externalId, email: 'Cased@Example.TEST' });
      expect(await personById(t, id)).toMatchObject({ externalId });
    });

    it('links a person a sync already marked active', async () => {
      const id = await seedPerson(t.db, orgA, { email: 'synced@example.test', status: 'active' });
      const externalId = subject();
      expect(
        await linkPersonToSubject(t.db, { subject: externalId, email: 'synced@example.test' }),
      ).toBe(true);
      expect(await personById(t, id)).toMatchObject({ externalId, status: 'active' });
    });

    it('links nobody when no one has the email', async () => {
      expect(
        await linkPersonToSubject(t.db, { subject: subject(), email: 'nobody@example.test' }),
      ).toBe(false);
    });

    it('never links a deactivated person', async () => {
      const id = await seedPerson(t.db, orgA, {
        email: 'gone@example.test',
        status: 'deactivated',
        deactivatedAt: new Date(),
      });
      expect(
        await linkPersonToSubject(t.db, { subject: subject(), email: 'gone@example.test' }),
      ).toBe(false);
      expect(await personById(t, id)).toMatchObject({ externalId: null, status: 'deactivated' });
    });

    it('never replaces a sign-in id that is already there', async () => {
      const first = subject();
      const id = await seedPerson(t.db, orgA, { email: 'taken@example.test' });
      await linkPersonToSubject(t.db, { subject: first, email: 'taken@example.test' });

      const second = await linkPersonToSubject(t.db, {
        subject: subject(),
        email: 'taken@example.test',
      });

      expect(second).toBe(false);
      expect(await personById(t, id)).toMatchObject({ externalId: first });
    });

    it('links nobody when the email was added in two organisations', async () => {
      const [a, b] = [
        await seedPerson(t.db, orgA, { email: 'twice@example.test' }),
        await seedPerson(t.db, orgB, { email: 'twice@example.test' }),
      ];
      expect(
        await linkPersonToSubject(t.db, { subject: subject(), email: 'twice@example.test' }),
      ).toBe(false);
      expect(await personById(t, a)).toMatchObject({ externalId: null });
      expect(await personById(t, b)).toMatchObject({ externalId: null });
    });

    it('still links when the other person with that email is deactivated', async () => {
      await seedPerson(t.db, orgA, {
        email: 'rehired@example.test',
        status: 'deactivated',
        deactivatedAt: new Date(),
      });
      const id = await seedPerson(t.db, orgB, { email: 'rehired@example.test' });
      const externalId = subject();
      const linked = await linkPersonToSubject(t.db, {
        subject: externalId,
        email: 'rehired@example.test',
      });
      expect(linked).toBe(true);
      expect(await personById(t, id)).toMatchObject({ externalId });
    });

    it('still links when the other person with that email already signed in elsewhere', async () => {
      await seedPerson(t.db, orgA, { email: 'moved@example.test', externalId: subject() });
      const id = await seedPerson(t.db, orgB, { email: 'moved@example.test' });
      const externalId = subject();
      expect(
        await linkPersonToSubject(t.db, { subject: externalId, email: 'moved@example.test' }),
      ).toBe(true);
      expect(await personById(t, id)).toMatchObject({ externalId });
    });

    describe('with a name in the sign-in', () => {
      const nameAfter = async (given: Parameters<typeof seedPerson>[2]) => {
        const email = `${subject()}@example.test`;
        const id = await seedPerson(t.db, orgA, { email, ...given });
        await linkPersonToSubject(t.db, { subject: subject(), email, name: 'Ada Example' });
        const person = await personById(t, id);
        expect(person?.externalId).not.toBeNull();
        return person?.displayName;
      };

      it('gives it to a person who has none', async () => {
        expect(await nameAfter({})).toBe('Ada Example');
      });

      it('never replaces a name that is there', async () => {
        expect(await nameAfter({ displayName: 'Ada by hand' })).toBe('Ada by hand');
      });

      it.each([
        ['added the person', { source: 'scim', sourceId: 'directory-ada' }],
        ['gave them a user name', { scimUserName: 'ada' }],
        ['gave them parts of a name', { scimName: { givenName: 'Ada' } }],
      ])('leaves it to the directory when SCIM %s', async (_case, managed) => {
        expect(await nameAfter(managed)).toBeNull();
      });
    });

    it('leaves the name empty when the sign-in has none', async () => {
      const id = await seedPerson(t.db, orgA, { email: 'nameless@example.test' });
      await linkPersonToSubject(t.db, { subject: subject(), email: 'nameless@example.test' });
      expect(await personById(t, id)).toMatchObject({ displayName: null });
    });
  });

  describe('markSignedIn', () => {
    it('makes a person a sync added with a sign-in id active', async () => {
      const id = await seedPerson(t.db, orgA, { externalId: subject() });
      await markSignedIn(t.db, id);
      expect(await personById(t, id)).toMatchObject({ status: 'active' });
    });

    it('leaves a deactivated person deactivated', async () => {
      const id = await seedPerson(t.db, orgA, {
        externalId: subject(),
        status: 'deactivated',
        deactivatedAt: new Date(),
      });
      await markSignedIn(t.db, id);
      expect(await personById(t, id)).toMatchObject({ status: 'deactivated' });
    });
  });
});
