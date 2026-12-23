import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders } from './migrations-up-to.js';
import { MIGRATIONS_FOLDER, openTestDb, seedOrganisation } from './test-db.js';

afterAll(removeMigrationFolders);

const { entries } = JSON.parse(
  readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
) as { entries: { tag: string }[] };
const samplesAt = entries.findIndex(({ tag }) => tag.endsWith('_people_search_samples'));

it('keeps more names and emails of the people already there, without waiting for an analyze', async () => {
  const { db, close } = await openTestDb(migrationsUpTo(entries[samplesAt - 1].tag));
  try {
    const org = await seedOrganisation(db);
    await db.execute(
      sql`insert into users (organisation_id, email, display_name)
          select ${org}::uuid, 'p' || g || '@old.test', 'Person ' || g from generate_series(1, 3000) g`,
    );
    const kept = async () => {
      const { rows } = await db.execute(
        sql`select attname, array_length(histogram_bounds::text::text[], 1) as values from pg_stats
            where tablename = 'users' and attname in ('display_name', 'email') order by attname`,
      );
      return rows;
    };
    await db.execute(sql`analyze users`);
    expect(await kept()).toEqual([
      { attname: 'display_name', values: 101 },
      { attname: 'email', values: 101 },
    ]);
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    expect(await kept()).toEqual([
      { attname: 'display_name', values: 1001 },
      { attname: 'email', values: 1001 },
    ]);
  } finally {
    await close();
  }
});

it('does not have Postgres note a new install as having no people', async () => {
  const { db, close } = await openTestDb();
  try {
    const { rows } = await db.execute(
      sql`select reltuples::int as people from pg_class where oid = 'users'::regclass`,
    );
    // -1 is "never looked".
    expect(rows).toEqual([{ people: -1 }]);
  } finally {
    await close();
  }
});
