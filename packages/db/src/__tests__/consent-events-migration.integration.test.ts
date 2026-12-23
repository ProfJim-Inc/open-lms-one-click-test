import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders, seedLegacyPerson } from './migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  reasonOf,
  seedOrganisation,
  type OpenTestDb,
  type TestDb,
} from './test-db.js';
import { recordConsent } from '../consents.js';
import * as schema from '../schema.js';

const LAST_BEFORE_CONSENT_EVENTS = '0006_cultured_maggott';

const upgrade = (db: TestDb) => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

async function seedConsent(db: TestDb) {
  const org = await seedOrganisation(db);
  const person = await seedLegacyPerson(db, org);
  await db.execute(sql`insert into consents (organisation_id, user_id, source, granted)
                       values (${org}, ${person}, 'crm', true)`);
  return { org, person };
}

const currentRows = (db: TestDb) =>
  db.execute(sql`select organisation_id, user_id, source, granted from consents`);

let t: OpenTestDb;

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE_CONSENT_EVENTS));
});

afterEach(async () => {
  await t.close();
});

afterAll(() => {
  removeMigrationFolders();
});

describe('upgrading a database that already has consents', () => {
  it('adds an empty history and leaves the current answers alone', async () => {
    await seedConsent(t.db);
    const before = (await currentRows(t.db)).rows;

    await upgrade(t.db);

    expect((await currentRows(t.db)).rows).toEqual(before);
    expect(await t.db.select().from(schema.consentEvents)).toEqual([]);
  });

  it('records a new answer over an existing one and keeps the history append-only', async () => {
    const { org, person } = await seedConsent(t.db);

    await upgrade(t.db);

    const event = await recordConsent(t.db, {
      organisationId: org,
      userId: person,
      source: 'crm',
      granted: false,
      noticeVersion: 'v1',
    });
    expect((await currentRows(t.db)).rows).toEqual([
      { organisation_id: org, user_id: person, source: 'crm', granted: false },
    ]);
    const reason = await reasonOf(
      t.db
        .update(schema.consentEvents)
        .set({ noticeVersion: 'v0' })
        .where(eq(schema.consentEvents.id, event.id)),
    );
    expect(reason).toMatch(/append-only/);
  });
});
