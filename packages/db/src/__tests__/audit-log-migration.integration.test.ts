import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders } from './migrations-up-to.js';
import { MIGRATIONS_FOLDER, openTestDb, seedOrganisation, type OpenTestDb } from './test-db.js';
import { listAuditEvents } from '../audit-log/index.js';
import { recordAudit } from '../audit.js';

interface Journal {
  entries: { tag: string; when: number }[];
}
const journal = JSON.parse(
  readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
) as Journal;

// Found by position, not by name: the number moves when other migrations land first.
const indexesAt = journal.entries.findIndex((entry) => entry.tag.endsWith('_audit_log_indexes'));
const LAST_BEFORE = journal.entries[indexesAt - 1].tag;
const NEW_INDEXES = [
  'audit_events_org_action',
  'audit_events_org_actor',
  'audit_events_org_actor_type',
];

const indexesOf = async (t: OpenTestDb) => {
  const { rows } = await t.db.execute(
    sql`select indexname as name from pg_indexes where tablename = 'audit_events'`,
  );
  return (rows as { name: string }[]).map((row) => row.name);
};

let t: OpenTestDb;
beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(LAST_BEFORE));
});
afterEach(() => t.close());
afterAll(() => {
  removeMigrationFolders();
});

describe('an install at the migration before the audit log indexes', () => {
  it('starts from the one right before them, and they run after it', () => {
    expect(indexesAt).toBeGreaterThan(0);
    expect(journal.entries[indexesAt].when).toBeGreaterThan(journal.entries[indexesAt - 1].when);
  });

  it('gains the three indexes and still lists the records it had, by every filter', async () => {
    expect((await indexesOf(t)).filter((name) => NEW_INDEXES.includes(name))).toEqual([]);
    const org = await seedOrganisation(t.db);
    const actor = { organisationId: org, id: crypto.randomUUID(), requestId: null };
    const targetId = crypto.randomUUID();
    await t.db.transaction((tx) =>
      recordAudit(tx, actor, { action: 'role.given', targetId, details: { role: 'admin' } }),
    );

    await migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

    expect(await indexesOf(t)).toEqual(expect.arrayContaining(NEW_INDEXES));
    for (const filter of [
      { actorId: actor.id },
      { actorType: 'person' as const },
      { actions: ['role.given'] },
      { actions: ['role.given', 'role.removed'] },
    ]) {
      const outcome = await listAuditEvents(t.db, org, { limit: 10, ...filter });
      expect('page' in outcome && outcome.page.events.map((event) => event.subject.id)).toEqual([
        targetId,
      ]);
    }
  });
});
