import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders } from '../../../__tests__/migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  SQLSTATE,
  sqlStateOf,
  type OpenTestDb,
} from '../../../__tests__/test-db.js';

interface JournalEntry {
  tag: string;
  when: number;
}

const journal = JSON.parse(
  readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
) as { entries: JournalEntry[] };
// Found by its name, so a new number for this migration needs no change here.
const mine = journal.entries.findIndex((entry) => entry.tag.endsWith('_course_modules'));
const earlier = journal.entries.slice(0, Math.max(mine, 0));

let t: OpenTestDb;
let org: string;

const idOf = (result: { rows: unknown[] }) => (result.rows[0] as { id: string }).id;
const upgrade = () => migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

const OLD_COURSES = sql`select title, published, kind, content_url, duration_seconds,
  completion_rule, completion_percent, launch_target_id, thumbnail_url, updated_at
  from courses order by title`;

const tablesNamed = (name: string) =>
  t.db.execute(sql`select 1 from information_schema.tables where table_name = ${name}`);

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

describe('the migration for the modules and items of a course', () => {
  // The migrator skips a migration whose journal time is not after the last one applied.
  it('is dated after every migration before it, so an upgrade does not skip it', () => {
    expect(mine).toBeGreaterThan(0);
    const latestBefore = Math.max(...earlier.map((entry) => entry.when));
    expect(journal.entries[mine].when).toBeGreaterThan(latestBefore);
  });

  it('keeps every course from before as it was, and makes none of them a course of modules', async () => {
    const before = await t.db.execute(OLD_COURSES);

    await upgrade();

    expect((await t.db.execute(OLD_COURSES)).rows).toEqual(before.rows);
    const marked = await t.db.execute(
      sql`select count(*)::int as count from courses where has_modules`,
    );
    expect(marked.rows).toEqual([{ count: 0 }]);
  });

  it.each(['course_modules', 'course_items'])('adds %s, empty', async (table) => {
    expect((await tablesNamed(table)).rows).toEqual([]);

    await upgrade();

    expect((await tablesNamed(table)).rows).toHaveLength(1);
    const rows = await t.db.execute(
      sql`select count(*)::int as count from ${sql.identifier(table)}`,
    );
    expect(rows.rows).toEqual([{ count: 0 }]);
  });

  it('still refuses to publish a course from before that has no content', async () => {
    await upgrade();
    const published = t.db.execute(sql`update courses set published = true where title = 'Draft'`);
    expect(await sqlStateOf(published)).toBe(SQLSTATE.check);
  });

  // During an upgrade the API from before still runs, and it writes with these two statements.
  it('still takes what an API from before writes', async () => {
    await upgrade();
    const course = sql`(select id from courses where title = 'Link')`;
    const person = idOf(
      await t.db.execute(sql`insert into users (organisation_id, email, status)
        values (${org}, 'ada@example.test', 'active') returning id`),
    );
    await t.db.execute(sql`insert into enrolments (organisation_id, user_id, course_id)
      values (${org}, ${person}, ${course})`);
    const launch = () =>
      t.db.execute(sql`insert into attempts (organisation_id, enrolment_id, number)
        select organisation_id, id, 1 from enrolments where user_id = ${person}
        on conflict (enrolment_id, number) do update set last_activity_at = now()`);
    await launch();
    await launch();
    const upload = (version: number) =>
      t.db.execute(sql`insert into scorm_packages (id, organisation_id, course_id, version,
          scorm_version, title, launch_href, settings, file_count, total_bytes, storage_prefix)
        values (gen_random_uuid(), ${org}, ${course}, ${version}, '1.2', 'P', 'a.html', '{}', 1, 1, 'p/')`);
    await upload(1);
    await upload(2);

    expect(await sqlStateOf(upload(2))).toBe(SQLSTATE.unique);
    const kept = await t.db.execute(sql`select number, item_id from attempts`);
    expect(kept.rows).toEqual([{ number: 1, item_id: null }]);
  });
});
