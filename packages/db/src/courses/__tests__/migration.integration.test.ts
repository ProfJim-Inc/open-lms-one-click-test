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
const mine = journal.entries.findIndex((entry) => entry.tag.endsWith('_course_content_attempts'));
const earlier = journal.entries.slice(0, mine);
// Whatever number this migration has, the database it meets holds every migration before it.
const LAST_BEFORE_CONTENT = earlier[earlier.length - 1].tag;

let t: OpenTestDb;
let org: string;

const idOf = (result: { rows: unknown[] }) => (result.rows[0] as { id: string }).id;

async function addOldCourse(title: string, published: boolean): Promise<string> {
  return idOf(
    await t.db.execute(
      sql`insert into courses (organisation_id, title, published)
          values (${org}, ${title}, ${published}) returning id`,
    ),
  );
}

const upgrade = () => migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE_CONTENT));
  org = idOf(await t.db.execute(sql`insert into organisations (name) values ('o') returning id`));
});

afterEach(async () => {
  await t.close();
});

afterAll(removeMigrationFolders);

describe('the migration for course content and attempts', () => {
  // The migrator skips a migration whose journal time is not after the last one applied.
  it('is dated after every migration before it, so an upgrade does not skip it', () => {
    expect(mine).toBeGreaterThan(0);
    const latestBefore = Math.max(...earlier.map((entry) => entry.when));
    expect(journal.entries[mine].when).toBeGreaterThan(latestBefore);
  });

  it('runs on a database that holds every earlier migration, courses and enrolments', async () => {
    const course = await addOldCourse('Course', false);
    const person = idOf(
      await t.db.execute(
        sql`insert into users (organisation_id, email) values (${org}, 'b@example.test') returning id`,
      ),
    );
    await t.db.execute(
      sql`insert into enrolments (organisation_id, user_id, course_id)
          values (${org}, ${person}, ${course})`,
    );

    await upgrade();

    const constraints = await t.db.execute(
      sql`select conname as name, confdeltype::text as on_delete from pg_constraint
          where conname in ('enrolments_course_id_courses_id_fk', 'enrolments_course_organisation_fk',
            'attempts_enrolment_organisation_fk', 'courses_published_is_launchable')
          order by conname`,
    );
    expect(constraints.rows).toEqual([
      { name: 'attempts_enrolment_organisation_fk', on_delete: 'c' },
      { name: 'courses_published_is_launchable', on_delete: ' ' },
      { name: 'enrolments_course_id_courses_id_fk', on_delete: 'a' },
      { name: 'enrolments_course_organisation_fk', on_delete: 'a' },
    ]);
    await expect(t.db.execute(sql`delete from courses where id = ${course}`)).rejects.toThrow();
    const attempts = await t.db.execute(sql`select count(*)::int as count from attempts`);
    expect(attempts.rows).toEqual([{ count: 0 }]);
  });
});

describe('upgrading a database that already has courses', () => {
  it('keeps each course, with no content, and unpublishes it', async () => {
    await addOldCourse('Was published', true);
    await addOldCourse('Was a draft', false);

    await upgrade();

    const rows = await t.db.execute(
      sql`select title, published, kind, content_url, completion_rule from courses order by title`,
    );
    const empty = { published: false, kind: null, content_url: null, completion_rule: null };
    expect(rows.rows).toEqual([
      { title: 'Was a draft', ...empty },
      { title: 'Was published', ...empty },
    ]);
  });

  it('cuts a title that is longer than the new limit, and names one that was empty', async () => {
    await addOldCourse('a'.repeat(5000), false);
    await addOldCourse('', false);

    await upgrade();

    const rows = await t.db.execute(sql`select title from courses order by title`);
    expect(rows.rows).toEqual([{ title: 'Untitled' }, { title: 'a'.repeat(200) }]);
  });

  it('keeps each enrolment and what it had recorded', async () => {
    const course = await addOldCourse('Course', true);
    const person = idOf(
      await t.db.execute(
        sql`insert into users (organisation_id, email) values (${org}, 'a@example.test') returning id`,
      ),
    );
    await t.db.execute(
      sql`insert into enrolments (organisation_id, user_id, course_id, completed_at)
          values (${org}, ${person}, ${course}, '2026-01-02T03:04:05Z')`,
    );

    await upgrade();

    const rows = await t.db.execute(
      sql`select user_id, course_id, removed_at, completed_at is not null as completed from enrolments`,
    );
    expect(rows.rows).toEqual([
      { user_id: person, course_id: course, removed_at: null, completed: true },
    ]);
  });
});
