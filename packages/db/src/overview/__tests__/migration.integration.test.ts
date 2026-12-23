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
const mine = journal.entries.findIndex((entry) => entry.tag.endsWith('_overview'));
const earlier = journal.entries.slice(0, mine);
// Whatever number this migration has, the database it meets holds every migration before it.
const LAST_BEFORE = earlier[earlier.length - 1].tag;

let t: OpenTestDb;

const rowsOf = async <T>(query: ReturnType<typeof sql>) =>
  (await t.db.execute(query)).rows as unknown as T[];
const idOf = async (query: ReturnType<typeof sql>) => (await rowsOf<{ id: string }>(query))[0].id;
const upgrade = () => migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE));
});

afterEach(async () => {
  await t.close();
});

afterAll(removeMigrationFolders);

// Only the columns the database had before this migration, written by hand.
async function learnerWithAttempts(org: string, course: string, lastActivity: string[]) {
  const person = await idOf(
    sql`insert into users (organisation_id, email, status, external_id)
        values (${org}, ${`${crypto.randomUUID()}@example.test`}, 'active', ${crypto.randomUUID()})
        returning id`,
  );
  const enrolment = await idOf(
    sql`insert into enrolments (organisation_id, user_id, course_id)
        values (${org}, ${person}, ${course}) returning id`,
  );
  for (const [i, at] of lastActivity.entries()) {
    await t.db.execute(
      sql`insert into attempts (organisation_id, enrolment_id, number, last_activity_at)
          values (${org}, ${enrolment}, ${i + 1}, ${at}::timestamptz)`,
    );
  }
  return person;
}

describe('the migration for the overview', () => {
  it('is dated after every migration before it, so an upgrade does not skip it', () => {
    expect(mine).toBeGreaterThan(0);
    const latestBefore = Math.max(...earlier.map((entry) => entry.when));
    expect(journal.entries[mine].when).toBeGreaterThan(latestBefore);
  });

  it('notes each person who learned before it, at their latest activity', async () => {
    const org = await idOf(sql`insert into organisations (name) values ('o') returning id`);
    const course = await idOf(
      sql`insert into courses (organisation_id, title) values (${org}, 'c') returning id`,
    );
    const busy = await learnerWithAttempts(org, course, [
      '2026-11-02T09:00:00Z',
      '2026-12-01T09:00:00Z',
    ]);
    await learnerWithAttempts(org, course, []);

    await upgrade();

    const noted = await rowsOf<{ user_id: string; at: string }>(
      sql`select user_id, to_char(last_active_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') as at
          from learner_activity`,
    );
    expect(noted).toEqual([{ user_id: busy, at: '2026-12-01T09:00' }]);
  });

  it('runs on a database with nobody in it', async () => {
    await upgrade();
    expect(await rowsOf(sql`select * from learner_activity`)).toEqual([]);
  });
});
