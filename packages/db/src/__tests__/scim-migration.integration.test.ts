import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders, seedLegacyPerson } from './migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  reasonOf,
  seedOrganisation,
  SQLSTATE,
  sqlStateOf,
} from './test-db.js';
import { recordAudit } from '../audit.js';
import { auditEvents, users } from '../schema.js';

afterAll(removeMigrationFolders);

it('keeps the old actors, accepts SCIM actors and reserves existing usernames on upgrade', async () => {
  const { db, close } = await openTestDb(migrationsUpTo('0011_people_search'));
  try {
    const organisationId = await seedOrganisation(db);
    const id = await seedLegacyPerson(db, organisationId, { email: 'ada@example.test' });
    await db.execute(sql`insert into audit_events (organisation_id, actor_id, action, target_type, target_id)
      values (${organisationId}, ${id}, 'person.created', 'person', ${id})`);

    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const tokenId = crypto.randomUUID();
    await db.transaction((tx) =>
      recordAudit(
        tx,
        { type: 'scim_token', id: tokenId, organisationId, requestId: 'sync' },
        { action: 'person.updated', targetId: id, details: { changed: ['displayName'] } },
      ),
    );
    const events = await db.select().from(auditEvents);
    expect(events).toContainEqual(expect.objectContaining({ actorType: 'person', actorId: id }));
    expect(events).toContainEqual(
      expect.objectContaining({ actorType: 'scim_token', actorId: tokenId }),
    );
    expect(
      await sqlStateOf(
        db.execute(sql`insert into audit_events (organisation_id, actor_type, action, target_type, target_id)
        values (${organisationId}, 'unknown', 'person.created', 'person', ${id})`),
      ),
    ).toBe(SQLSTATE.check);
    expect(
      await sqlStateOf(
        db.execute(sql`insert into audit_events (organisation_id, actor_id, action, target_type, target_id)
        values (${organisationId}, 'not-a-uuid', 'person.created', 'person', ${id})`),
      ),
    ).toBe('22P02');
    expect(
      await sqlStateOf(
        db.insert(users).values({
          organisationId,
          email: 'another@example.test',
          scimUserName: 'ADA@example.test',
        }),
      ),
    ).toBe(SQLSTATE.unique);
    expect(
      await sqlStateOf(
        db.insert(users).values({
          organisationId: await seedOrganisation(db),
          email: 'another@example.test',
          scimUserName: 'Ada@example.test',
        }),
      ),
    ).toBeUndefined();
  } finally {
    await close();
  }
});

it('reports every row with a case-insensitive username conflict within its organisation', async () => {
  const { db, close } = await openTestDb(migrationsUpTo('0011_people_search'));
  try {
    // Simulate an installation missing the lower-case email check introduced in 0002.
    await db.execute(sql`alter table users drop constraint users_email_lower_case`);
    const org = await seedOrganisation(db);
    for (const email of [
      'Ada@example.test',
      'ada@example.test',
      'Bob@example.test',
      'BOB@example.test',
    ]) {
      await seedLegacyPerson(db, org, { email });
    }
    await seedLegacyPerson(db, await seedOrganisation(db), { email: 'ada@example.test' });

    const reason = await reasonOf(migrate(db, { migrationsFolder: MIGRATIONS_FOLDER }));
    expect(reason).toMatch(/4 conflicting rows/i);
    expect(reason).toMatch(/must be merged first/i);
  } finally {
    await close();
  }
});
