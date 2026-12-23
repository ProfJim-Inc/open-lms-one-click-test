import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql, type SQL } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrationsUpTo, removeMigrationFolders } from './migrations-up-to.js';
import { MIGRATIONS_FOLDER, openTestDb, type OpenTestDb } from './test-db.js';

// Found by its place in the journal, so a new number for this migration needs no change here.
function migrationBefore(name: string): string {
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: { tag: string }[] };
  const at = journal.entries.findIndex((entry) => entry.tag.endsWith(name));
  if (at < 1) {
    throw new Error(`no migration ends in ${name} with one before it`);
  }
  return journal.entries[at - 1].tag;
}

const BEFORE_RULES = migrationBefore('_enrolment_rules');

const TRIGGERS = [
  'enrolment_rules_apply_added',
  'enrolment_rules_apply_changed_from',
  'enrolment_rules_apply_changed_to',
  'enrolment_rules_apply_removed',
  'group_members_apply_rules_added',
  'group_members_apply_rules_changed_from',
  'group_members_apply_rules_changed_to',
  'group_members_apply_rules_removed',
  'org_unit_members_apply_rules_added',
  'org_unit_members_apply_rules_changed_from',
  'org_unit_members_apply_rules_changed_to',
  'org_unit_members_apply_rules_removed',
  'org_units_zz_apply_rules_after_move',
  'users_apply_rules_added',
  'users_apply_rules_reactivated',
];

let t: OpenTestDb;
let n = 0;

const rows = async <Row>(query: SQL): Promise<Row[]> =>
  (await t.db.execute(query)).rows as unknown as Row[];
const idOf = async (query: SQL): Promise<string> => (await rows<{ id: string }>(query))[0].id;

interface Before {
  org: string;
  course: string;
  group: string;
  member: string;
  standing: string;
  removed: string;
}

// What an install holds before rules exist: people, a group, and enrolments made by hand.
async function installBefore(): Promise<Before> {
  const person = (org: string) => {
    n += 1;
    return idOf(sql`insert into users (organisation_id, email, status)
                    values (${org}, ${`person${n}@example.test`}, 'active') returning id`);
  };
  const org = await idOf(sql`insert into organisations (name) values ('before') returning id`);
  const course = await idOf(
    sql`insert into courses (organisation_id, title) values (${org}, 'Old course') returning id`,
  );
  const group = await idOf(
    sql`insert into groups (organisation_id, name) values (${org}, 'Old group') returning id`,
  );
  const [member, standing, removed] = [await person(org), await person(org), await person(org)];
  await t.db.execute(sql`insert into group_members (organisation_id, group_id, user_id)
                         values (${org}, ${group}, ${member})`);
  await t.db.execute(sql`insert into enrolments (organisation_id, user_id, course_id)
                         values (${org}, ${standing}, ${course})`);
  await t.db.execute(sql`insert into enrolments (organisation_id, user_id, course_id, removed_at)
                         values (${org}, ${removed}, ${course}, now())`);
  return { org, course, group, member, standing, removed };
}

const enrolmentsOf = (course: string) =>
  rows<{ user_id: string; by_hand: boolean; removed: boolean }>(
    sql`select user_id, by_hand, removed_at is not null as removed from enrolments
        where course_id = ${course} order by by_hand desc, removed_at is not null`,
  );

beforeEach(async () => {
  t = await openTestDb(migrationsUpTo(BEFORE_RULES));
});

afterEach(async () => {
  await t.close();
});

afterAll(() => {
  removeMigrationFolders();
});

describe('an install at the migration before enrolment rules', () => {
  it('upgrades, and every enrolment it had counts as made by hand', async () => {
    const before = await installBefore();

    await migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

    expect(await enrolmentsOf(before.course)).toEqual([
      { user_id: before.standing, by_hand: true, removed: false },
      { user_id: before.removed, by_hand: true, removed: true },
    ]);
  });

  it('has the rule tables, the view and every trigger afterwards', async () => {
    await migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

    const relations = await rows<{ relname: string }>(
      sql`select relname from pg_class where relname like 'enrolment_rule%' and relkind in ('r', 'v')
          order by relname`,
    );
    const triggers = await rows<{ tgname: string }>(
      sql`select tgname from pg_trigger where not tgisinternal
            and (tgname like '%apply_rules%' or tgname like 'enrolment_rules_apply%') order by tgname`,
    );
    expect(relations.map((row) => row.relname)).toEqual([
      'enrolment_rule_matches',
      'enrolment_rule_versions',
      'enrolment_rules',
    ]);
    expect(triggers.map((row) => row.tgname)).toEqual(TRIGGERS);
  });

  it('then enrols the people it already had when a rule is made, and leaves the old rows alone', async () => {
    const before = await installBefore();
    await migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });

    await t.db.execute(sql`insert into enrolment_rules (organisation_id, course_id, kind, group_id)
                           values (${before.org}, ${before.course}, 'group', ${before.group})`);

    expect(await enrolmentsOf(before.course)).toEqual([
      { user_id: before.standing, by_hand: true, removed: false },
      { user_id: before.removed, by_hand: true, removed: true },
      { user_id: before.member, by_hand: false, removed: false },
    ]);
  });
});
