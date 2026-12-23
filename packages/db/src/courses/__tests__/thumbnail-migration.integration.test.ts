import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders } from '../../__tests__/migrations-up-to.js';
import { MIGRATIONS_FOLDER, openTestDb, type OpenTestDb } from '../../__tests__/test-db.js';

interface JournalEntry {
  tag: string;
  when: number;
}

const journal = JSON.parse(
  readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
) as { entries: JournalEntry[] };
// Found by its name, so a new number for this migration needs no change here.
const mine = journal.entries.findIndex((entry) => entry.tag.endsWith('_course_thumbnail'));
const earlier = journal.entries.slice(0, Math.max(mine, 0));

let t: OpenTestDb;
let org: string;

const idOf = (result: { rows: unknown[] }) => (result.rows[0] as { id: string }).id;
const upgrade = () => migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

const OLD_COURSES = sql`select title, published, kind, content_url, completion_rule
  from courses order by title`;

const addWithThumbnail = (title: string, address: string) =>
  t.db.execute(sql`insert into courses (organisation_id, title, thumbnail_url)
                   values (${org}, ${title}, ${address})`);

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(earlier[earlier.length - 1]?.tag ?? ''));
  org = idOf(await t.db.execute(sql`insert into organisations (name) values ('o') returning id`));
  await t.db.execute(
    sql`insert into courses (organisation_id, title, published, kind, content_url, completion_rule)
        values (${org}, 'Draft', false, null, null, null),
               (${org}, 'Link', true, 'link', 'https://example.test/page', 'on_open')`,
  );
});

afterEach(async () => {
  await t.close();
});

afterAll(removeMigrationFolders);

describe('the migration that lets a course carry a thumbnail', () => {
  // The migrator skips a migration whose journal time is not after the last one applied.
  it('is dated after every migration before it, so an upgrade does not skip it', () => {
    expect(mine).toBeGreaterThan(0);
    const latestBefore = Math.max(...earlier.map((entry) => entry.when));
    expect(journal.entries[mine].when).toBeGreaterThan(latestBefore);
  });

  it('keeps every course from before as it was, with no thumbnail', async () => {
    const before = await t.db.execute(OLD_COURSES);

    await upgrade();

    expect((await t.db.execute(OLD_COURSES)).rows).toEqual(before.rows);
    const withOne = await t.db.execute(
      sql`select count(*)::int as count from courses where thumbnail_url is not null`,
    );
    expect(withOne.rows).toEqual([{ count: 0 }]);
  });

  it('has nowhere to keep a thumbnail before it, and stores one after it', async () => {
    const address = 'https://images.example.test/safety.webp';
    await expect(addWithThumbnail('Early', address)).rejects.toThrow();

    await upgrade();

    await addWithThumbnail('Pictured', address);
    const stored = await t.db.execute(
      sql`select thumbnail_url from courses where title = 'Pictured'`,
    );
    expect(stored.rows).toEqual([{ thumbnail_url: address }]);
  });
});
