import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { organisationSetups as setups, organisations } from '../schema.js';
import { migrationsUpTo, removeMigrationFolders } from './migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  seedOrganisation,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from './test-db.js';

afterAll(removeMigrationFolders);

it('marks every existing organisation complete on upgrade without inventing answers', async () => {
  const { db, close } = await openTestDb(migrationsUpTo('0023_cmi5'));
  try {
    const existing = await db
      .insert(organisations)
      .values([{ name: 'First', createdAt: new Date(0) }, { name: 'Second' }])
      .returning();
    // A server's local time zone must not change when an organisation finished setup.
    await db.execute(sql`set time zone 'America/New_York'`);
    const start = new Date();
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const rows = await db.select().from(setups);
    expect(rows).toHaveLength(2);
    for (const { id } of existing) {
      expect(rows).toContainEqual({
        organisationId: id,
        completedAt: expect.any(Date),
        version: 1,
        signIn: null,
        people: null,
        content: null,
      });
    }
    for (const row of rows) {
      expect(row.completedAt.getTime()).toBeGreaterThanOrEqual(start.getTime());
      expect(row.completedAt.getTime()).toBeLessThanOrEqual(Date.now());
    }
  } finally {
    await close();
  }
});

describe('setup on a fresh install', () => {
  let t: OpenTestDb;
  beforeAll(async () => {
    t = await openTestDb();
  });
  afterAll(() => t.close());

  it('leaves a new organisation without a setup row', async () => {
    const id = await seedOrganisation(t.db);
    expect(await t.db.select().from(setups).where(eq(setups.organisationId, id))).toEqual([]);
  });

  it('keeps one setup per organisation and deletes it with the organisation', async () => {
    const organisationId = await seedOrganisation(t.db);
    const insert = () => t.db.insert(setups).values({ organisationId });
    await insert();
    expect(await sqlStateOf(insert())).toBe(SQLSTATE.unique);
    await t.db.delete(organisations).where(eq(organisations.id, organisationId));
    expect(await sqlStateOf(insert())).toBe(SQLSTATE.foreignKey);
    expect(
      await t.db.select().from(setups).where(eq(setups.organisationId, organisationId)),
    ).toEqual([]);
  });

  it.each([
    { signIn: 'company', people: 'sync', content: 'bring' },
    { signIn: 'google', people: 'first-sign-in', content: 'upload' },
    { signIn: 'password', people: 'csv', content: 'empty' },
  ] as const)('accepts all three answers %j', async (answers) => {
    const organisationId = await seedOrganisation(t.db);
    const [row] = await t.db
      .insert(setups)
      .values({ organisationId, ...answers })
      .returning();
    expect(row).toEqual({ organisationId, ...answers, completedAt: expect.any(Date), version: 1 });
  });

  it.each([
    [null, 'sync', 'bring'],
    ['company', null, 'bring'],
    ['company', 'sync', null],
    ['company', null, null],
    [null, 'sync', null],
    [null, null, 'bring'],
    ['other', 'sync', 'bring'],
    ['company', 'other', 'bring'],
    ['company', 'sync', 'other'],
  ])('refuses partial or unknown answers (%s, %s, %s)', async (signIn, people, content) => {
    const id = await seedOrganisation(t.db);
    const insert = t.db
      .execute(sql`insert into organisation_setups (organisation_id, sign_in, people, content)
      values (${id}, ${signIn}, ${people}, ${content})`);
    expect(await sqlStateOf(insert)).toBe(SQLSTATE.check);
  });

  it.each(['completed_at', 'version'])('requires %s', async (column) => {
    const id = await seedOrganisation(t.db);
    const insert = t.db
      .execute(sql`insert into organisation_setups (organisation_id, ${sql.identifier(column)})
      values (${id}, null)`);
    expect(await sqlStateOf(insert)).toBe('23502');
  });
});
