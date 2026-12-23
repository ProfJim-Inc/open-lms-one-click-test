import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { MIGRATIONS_FOLDER, type TestDb } from './test-db.js';

interface JournalEntry {
  idx: number;
  tag: string;
}

interface Journal {
  entries: JournalEntry[];
}

const tempFolders: string[] = [];

// The migrator applies the whole journal, so an earlier state needs a folder that stops there.
export function migrationsUpTo(lastTag: string): string {
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
  ) as Journal;
  const last = journal.entries.findIndex((entry) => entry.tag === lastTag);
  const kept = journal.entries.slice(0, last + 1);

  const folder = mkdtempSync(join(tmpdir(), 'lms-migrations-'));
  tempFolders.push(folder);
  mkdirSync(join(folder, 'meta'));
  writeFileSync(
    join(folder, 'meta', '_journal.json'),
    JSON.stringify({ ...journal, entries: kept }),
  );
  for (const { tag } of kept) {
    cpSync(join(MIGRATIONS_FOLDER, `${tag}.sql`), join(folder, `${tag}.sql`));
  }
  return folder;
}

export function removeMigrationFolders(): void {
  for (const folder of tempFolders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
}

// Drizzle inserts every mapped column, even when omitted. Seed only the columns present
// in the historical databases these migrations start from.
export async function seedLegacyPerson(
  db: TestDb,
  organisationId: string,
  given: { email?: string; displayName?: string | null } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  const email = given.email ?? `${id}@example.test`;
  await db.execute(sql`insert into users (id, organisation_id, email, display_name)
    values (${id}, ${organisationId}, ${email}, ${given.displayName ?? null})`);
  return id;
}
