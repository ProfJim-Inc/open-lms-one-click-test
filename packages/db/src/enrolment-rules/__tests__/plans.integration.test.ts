import { sql, type SQL } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { applyAll, standing } from '../../__tests__/enrolment-rules.js';
import {
  openExplainedDb,
  tooMuch,
  type ExplainedDb,
  type Work,
} from '../../__tests__/explained-db.js';
import { seedGroup, seedManyMembers } from '../../__tests__/groups.js';
import { seedOrganisation, seedUnit } from '../../__tests__/test-db.js';

const NOTHING = { enrolled: 0, restored: 0, removed: 0 };
type Kind = 'group' | 'unit' | 'organisation';

let t: ExplainedDb;

beforeEach(async () => {
  t = await openExplainedDb();
});

afterEach(async () => {
  await t.close();
});

async function organisationOf(people: number) {
  const org = await seedOrganisation(t.db);
  const course = await seedCourse(t.db, org);
  const [group, unit] = [await seedGroup(t.db, org), await seedUnit(t.db, org)];
  await seedManyMembers(t.db, org, group, people);
  await t.db.execute(sql`insert into org_unit_members (organisation_id, org_unit_id, user_id)
    select organisation_id, ${unit}::uuid, id from users where organisation_id = ${org}`);
  const rule = (kind: Kind): SQL =>
    sql`insert into enrolment_rules (organisation_id, course_id, kind, group_id, org_unit_id)
        values (${org}, ${course}, ${kind}, ${kind === 'group' ? group : null}::uuid,
          ${kind === 'unit' ? unit : null}::uuid)`;
  const noRule = sql`delete from enrolment_rules where course_id = ${course}`;
  const everything = sql`select enrolment_rules_apply(${org}, null, null)`;
  const everyone = sql`select enrolment_rules_apply(${org},
    array(select id from users where organisation_id = ${org}), null)`;
  return { org, course, group, rule, noRule, everything, everyone };
}

describe('the reading of plans', () => {
  it('sees a join inside a function that compares each with each', async () => {
    await t.db.execute(sql`create function joined() returns bigint language plpgsql
      set enable_hashjoin = off set enable_mergejoin = off as $$
      begin
        return (select count(*) from generate_series(1, 200) a join generate_series(1, 200) b on a = b);
      end $$`);

    expect((await t.workOf(sql`select joined()`)).thrownAway).toBe(200 * 200 - 200);
  });

  it('sees a table that is read again for each row', async () => {
    const again = sql`select (select count(*) from generate_series(1, 200) b where b = a)
      from generate_series(1, 200) a`;

    expect((await t.workOf(again)).thrownAway).toBe(200 * 199);
  });

  it('sees rows looked up one by one in a list', async () => {
    const list = sql`select count(*) from generate_series(1, 200) a
      where a = any (array(select b from generate_series(101, 400) b))`;

    expect((await t.workOf(list)).searchedInAList).toBe(200);
  });
});

// Which plan Postgres takes turns on its statistics, on dead rows and on the exact number of
// people. Told to avoid the joins that are always safe, it takes a nested loop wherever one can be.
describe('applying rules, when Postgres would rather take a nested loop', () => {
  const PEOPLE = 500;

  it.each<Kind>(['group', 'unit', 'organisation'])(
    'never compares each person with each, for a rule on a %s',
    async (kind) => {
      const { org, course, rule, noRule, everything, everyone } = await organisationOf(PEOPLE);
      const withoutIt = sql`update enrolments set removed_at = now() where course_id = ${course}`;
      await t.db.execute(sql`select set_config('enable_hashjoin', 'off', false),
        set_config('enable_mergejoin', 'off', false)`);
      const work: Record<string, Work> = {};

      work.enrolled = await t.workOf(rule(kind));
      work.checked = await t.workOf(everything);
      work.checkedByPerson = await t.workOf(everyone);
      work.removed = await t.workOf(noRule);
      expect(await standing(t.db, course)).toEqual([]);
      work.back = await t.workOf(rule(kind));
      expect(await standing(t.db, course)).toHaveLength(PEOPLE);
      await t.db.execute(withoutIt);
      work.allBack = await t.workOf(everything);
      await t.db.execute(withoutIt);
      work.backByPerson = await t.workOf(everyone);

      expect(await applyAll(t.db, org)).toEqual(NOTHING);
      expect(await standing(t.db, course)).toHaveLength(PEOPLE);
      expect(tooMuch(work, PEOPLE)).toEqual([]);
    },
  );
});

// Each of these once made an apply take the better part of a minute.
describe('applying rules to thousands of people, when Postgres last looked', () => {
  const PEOPLE = 6000;
  const analyse = () => t.db.execute(sql`analyze`);

  it('at one person with a course: all get it, lose it and get it back', async () => {
    await t.db.execute((await organisationOf(1)).rule('group'));
    await analyse();
    const { course, rule, noRule } = await organisationOf(PEOPLE);
    const work: Record<string, Work> = {};

    work.enrolled = await t.workOf(rule('group'));
    work.removed = await t.workOf(noRule);
    expect(await standing(t.db, course)).toEqual([]);
    work.back = await t.workOf(rule('group'));

    expect(await standing(t.db, course)).toHaveLength(PEOPLE);
    expect(tooMuch(work, PEOPLE)).toEqual([]);
  });

  it('at a few people without a rule: a second rule keeps all, and nothing is left to do', async () => {
    await organisationOf(5);
    await analyse();
    const { org, course, group, rule, everything } = await organisationOf(PEOPLE);
    const work: Record<string, Work> = {};

    work.enrolled = await t.workOf(rule('group'));
    work.enrolledTwice = await t.workOf(rule('unit'));
    work.kept = await t.workOf(sql`delete from group_members where group_id = ${group}`);
    work.checked = await t.workOf(everything);

    expect(await applyAll(t.db, org)).toEqual(NOTHING);
    expect(await standing(t.db, course)).toHaveLength(PEOPLE);
    expect(tooMuch(work, PEOPLE)).toEqual([]);
  });

  it('when nobody had the course: all get it back and lose it again', async () => {
    const { course, rule, noRule } = await organisationOf(PEOPLE);
    await t.db.execute(rule('organisation'));
    await t.db.execute(noRule);
    await analyse();
    const work: Record<string, Work> = {};

    work.back = await t.workOf(rule('organisation'));
    expect(await standing(t.db, course)).toHaveLength(PEOPLE);
    work.removed = await t.workOf(noRule);

    expect(await standing(t.db, course)).toEqual([]);
    expect(tooMuch(work, PEOPLE)).toEqual([]);
  });
});
