import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders } from '../../__tests__/migrations-up-to.js';
import {
  MIGRATIONS_FOLDER,
  openTestDb,
  sqlStateOf,
  SQLSTATE,
  type OpenTestDb,
} from '../../__tests__/test-db.js';

interface JournalEntry {
  tag: string;
  when: number;
}

const journal = JSON.parse(
  readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
) as { entries: JournalEntry[] };
const mine = journal.entries.findIndex((entry) => entry.tag.endsWith('_lti'));
const earlier = journal.entries.slice(0, mine);
// Whatever number this migration has, the database it meets holds every migration before it.
const LAST_BEFORE_LTI = earlier[earlier.length - 1].tag;

let t: OpenTestDb;
let org: string;

const idOf = (result: { rows: unknown[] }) => (result.rows[0] as { id: string }).id;
const upgrade = () => migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE_LTI));
  org = idOf(await t.db.execute(sql`insert into organisations (name) values ('o') returning id`));
});

afterEach(async () => {
  await t.close();
});

afterAll(removeMigrationFolders);

describe('the LTI migration', () => {
  it('is dated after every migration before it, so an upgrade does not skip it', () => {
    expect(mine).toBeGreaterThan(0);
    const latestBefore = Math.max(...earlier.map((entry) => entry.when));
    expect(journal.entries[mine].when).toBeGreaterThan(latestBefore);
  });

  it('keeps the courses there were, and an LTI course needs a tool afterwards', async () => {
    const link = idOf(
      await t.db.execute(sql`insert into courses
        (organisation_id, title, published, kind, content_url, completion_rule)
        values (${org}, 'Link', true, 'link', 'https://example.test/', 'on_confirm')
        returning id`),
    );
    const empty = idOf(
      await t.db.execute(
        sql`insert into courses (organisation_id, title) values (${org}, 'Empty') returning id`,
      ),
    );
    await upgrade();
    const kept = await t.db.execute(sql`select id, kind, lti_tool_id from courses order by title`);
    expect(kept.rows).toEqual([
      { id: empty, kind: null, lti_tool_id: null },
      { id: link, kind: 'link', lti_tool_id: null },
    ]);
    const toolless = sql`insert into courses
      (organisation_id, title, kind, content_url, completion_rule)
      values (${org}, 'Tool', 'lti', 'https://tool.example.test/', 'tool_reports')`;
    expect(await sqlStateOf(t.db.execute(toolless))).toBe(SQLSTATE.check);
  });

  it('makes the LTI tables empty, with no platform key until one is needed', async () => {
    await upgrade();
    for (const table of ['lti_tools', 'lti_platform_keys', 'lti_launches', 'lti_results']) {
      const rows = await t.db.execute(sql`select count(*)::int as n from ${sql.identifier(table)}`);
      expect(rows.rows).toEqual([{ n: 0 }]);
    }
  });
});
