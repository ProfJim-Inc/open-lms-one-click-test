import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, describe, expect, it } from 'vitest';
import { applyAll, enrolmentOf } from '../../__tests__/enrolment-rules.js';
import { applyAllPaths, onPath, seedAssignment, seedPath } from '../../__tests__/learning-paths.js';
import { migrationsUpTo, removeMigrationFolders } from '../../__tests__/migrations-up-to.js';
import { MIGRATIONS_FOLDER, openTestDb } from '../../__tests__/test-db.js';

interface JournalEntry {
  tag: string;
  when: number;
}

const journal = JSON.parse(
  readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
) as { entries: JournalEntry[] };
const mine = journal.entries.findIndex((entry) => entry.tag.endsWith('_learning_paths'));
const earlier = journal.entries.slice(0, mine);

afterAll(removeMigrationFolders);

describe('the migration for learning paths', () => {
  // The migrator skips a migration whose journal time is not after the last one applied.
  it('is dated after every migration before it, so an upgrade does not skip it', () => {
    expect(mine).toBeGreaterThan(0);
    const latestBefore = Math.max(...earlier.map((entry) => entry.when));
    expect(journal.entries[mine].when).toBeGreaterThan(latestBefore);
  });

  it('keeps whom the rules enrolled, and lets a path reach people who were there before', async () => {
    const t = await openTestDb(migrationsUpTo(earlier[earlier.length - 1].tag));
    const idOf = async (query: ReturnType<typeof sql>) =>
      (await t.db.execute<{ id: string }>(query)).rows[0].id;
    try {
      const org = await idOf(sql`insert into organisations (name) values ('o') returning id`);
      const person = await idOf(
        sql`insert into users (organisation_id, email, status)
            values (${org}, 'a@example.test', 'active') returning id`,
      );
      const [ruled, onlyPath] = [
        await idOf(
          sql`insert into courses (organisation_id, title) values (${org}, 'R') returning id`,
        ),
        await idOf(
          sql`insert into courses (organisation_id, title) values (${org}, 'P') returning id`,
        ),
      ];
      await t.db.execute(
        sql`insert into enrolment_rules (organisation_id, course_id, kind)
            values (${org}, ${ruled}, 'organisation')`,
      );

      await migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

      expect(await applyAll(t.db, org)).toEqual({ enrolled: 0, restored: 0, removed: 0 });
      expect(await enrolmentOf(t.db, person, ruled)).toMatchObject({ removedAt: null });
      const path = await seedPath(t.db, org, [onlyPath]);
      await seedAssignment(t.db, org, path, { kind: 'organisation' });
      expect(await onPath(t.db, path)).toEqual([person]);
      expect(await enrolmentOf(t.db, person, onlyPath)).toMatchObject({ removedAt: null });
      expect(await applyAllPaths(t.db, org)).toMatchObject({ added: 0, removed: 0 });
    } finally {
      await t.close();
    }
  });
});
