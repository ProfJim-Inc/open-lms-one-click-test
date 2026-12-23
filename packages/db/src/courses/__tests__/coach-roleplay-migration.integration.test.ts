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
const mine = journal.entries.findIndex((entry) =>
  entry.tag.endsWith('_course_coach_roleplay_kinds'),
);
const earlier = journal.entries.slice(0, mine);
// Whatever number this migration has, the database it meets holds every migration before it.
const LAST_BEFORE = earlier[earlier.length - 1].tag;

let t: OpenTestDb;
let org: string;

const idOf = (result: { rows: unknown[] }) => (result.rows[0] as { id: string }).id;
const upgrade = () => migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

const OLD_COURSES = sql`select title, published, kind, content_url, completion_rule,
  duration_seconds, completion_percent from courses order by title`;

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE));
  org = idOf(await t.db.execute(sql`insert into organisations (name) values ('o') returning id`));
  await t.db.execute(
    sql`insert into courses (organisation_id, title, published, kind, content_url, completion_rule,
                             duration_seconds, completion_percent)
        values (${org}, 'Draft', false, null, null, null, null, null),
               (${org}, 'Link', true, 'link', 'https://example.test/page', 'on_open', null, null),
               (${org}, 'Video', true, 'video', 'https://example.test/v.mp4', 'watched_share', 600, 90)`,
  );
});

afterEach(async () => {
  await t.close();
});

afterAll(removeMigrationFolders);

describe('the migration that adds coach and roleplay courses', () => {
  // The migrator skips a migration whose journal time is not after the last one applied.
  it('is dated after every migration before it, so an upgrade does not skip it', () => {
    expect(mine).toBeGreaterThan(0);
    const latestBefore = Math.max(...earlier.map((entry) => entry.when));
    expect(journal.entries[mine].when).toBeGreaterThan(latestBefore);
  });

  it('keeps every course from before exactly as it was, with no target id', async () => {
    const before = await t.db.execute(OLD_COURSES);

    await upgrade();

    expect((await t.db.execute(OLD_COURSES)).rows).toEqual(before.rows);
    const targets = await t.db.execute(
      sql`select count(*)::int as count from courses where launch_target_id is not null`,
    );
    expect(targets.rows).toEqual([{ count: 0 }]);
  });

  it('refuses a coach before it, and stores one after it', async () => {
    const addCoach = () =>
      t.db.execute(
        sql`insert into courses (organisation_id, title, kind, content_url, completion_rule)
            values (${org}, 'Coach', 'coach', 'https://coach.example.test', 'on_result')`,
      );
    await expect(addCoach()).rejects.toThrow();

    await upgrade();

    await t.db.execute(
      sql`insert into courses (organisation_id, title, kind, content_url, completion_rule,
                               launch_target_id)
          values (${org}, 'Coach', 'coach', 'https://coach.example.test', 'on_result', 'coach-7')`,
    );
    const stored = await t.db.execute(sql`select kind from courses where title = 'Coach'`);
    expect(stored.rows).toEqual([{ kind: 'coach' }]);
  });
});
