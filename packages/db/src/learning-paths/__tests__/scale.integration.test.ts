import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import {
  openExplainedDb,
  tooMuch,
  type ExplainedDb,
  type Work,
} from '../../__tests__/explained-db.js';
import { seedGroup, seedManyMembers } from '../../__tests__/groups.js';
import { applyAllPaths, onPath, seedPath } from '../../__tests__/learning-paths.js';
import { seedOrganisation } from '../../__tests__/test-db.js';

const PEOPLE = 500;

let t: ExplainedDb;

beforeAll(async () => {
  t = await openExplainedDb();
});

afterAll(async () => {
  await t.close();
});

// Told to avoid the joins that are always safe, Postgres takes a nested loop wherever one can be,
// as it does by itself on statistics from before the people were there.
it('never compares each person with each, whatever changes who is on a path', async () => {
  const org = await seedOrganisation(t.db);
  const group = await seedGroup(t.db, org);
  const path = await seedPath(t.db, org, [await seedCourse(t.db, org)]);
  await seedManyMembers(t.db, org, group, PEOPLE);
  await t.db.execute(sql`select set_config('enable_hashjoin', 'off', false),
    set_config('enable_mergejoin', 'off', false)`);
  const give = sql`insert into learning_path_assignments
    (organisation_id, path_id, kind, group_id, due_days) values (${org}, ${path}, 'group', ${group}, 30)`;
  const people = sql`select id from users where organisation_id = ${org}`;
  const work: Record<string, Work> = {};

  work.given = await t.workOf(give);
  work.redated = await t.workOf(sql`update learning_path_assignments set due_days = 9`);
  work.checked = await t.workOf(sql`select learning_paths_apply(${org}, null, null)`);
  work.checkedByPerson = await t.workOf(
    sql`select learning_paths_apply(${org}, array(${people}), null)`,
  );
  work.left = await t.workOf(sql`delete from group_members where group_id = ${group}`);
  expect(await onPath(t.db, path)).toEqual([]);
  work.cameBack = await t.workOf(sql`insert into group_members (organisation_id, group_id, user_id)
    select ${org}::uuid, ${group}::uuid, id from (${people}) p`);
  work.taken = await t.workOf(sql`delete from learning_path_assignments`);
  work.givenBack = await t.workOf(give);

  const nothing = { added: 0, restored: 0, removed: 0, redated: 0 };
  expect(await applyAllPaths(t.db, org)).toEqual(nothing);
  expect(await onPath(t.db, path)).toHaveLength(PEOPLE);
  expect(tooMuch(work, PEOPLE)).toEqual([]);
}, 60_000);
