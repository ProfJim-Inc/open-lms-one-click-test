import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestClient, seedOrganisation, type TestDb } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { wholeOrganisation, type UnitScope } from '../../unit-scope.js';
import { learningOf, teamsOf } from '../summary.js';

const PEOPLE = 20_000;
const COURSES = 200;
const COURSES_EACH = 10;
const UNITS = 400;

describe(`what the list says of a page of ${PEOPLE} people`, () => {
  let client: Awaited<ReturnType<typeof openTestClient>>;
  let db: TestDb;
  let whole: UnitScope;
  let everyUnit: UnitScope;
  let page: string[];
  const sent: { text: string; params: unknown[] }[] = [];

  beforeAll(async () => {
    client = await openTestClient();
    const logQuery = (text: string, params: unknown[]) => sent.push({ text, params });
    db = drizzle(client, { schema, logger: { logQuery } });
    const org = await seedOrganisation(db);
    whole = wholeOrganisation(org);
    await db.execute(sql`insert into users (organisation_id, email)
      select ${org}::uuid, 'p' || g || '@big.test' from generate_series(1, ${PEOPLE}) g`);
    await db.execute(sql`insert into courses
      (organisation_id, title, published, kind, content_url, completion_rule)
      select ${org}::uuid, 'Course ' || g, true, 'link', 'https://example.test/', 'on_confirm'
      from generate_series(1, ${COURSES}) g`);
    await db.execute(sql`
      with c as (select array_agg(id) as ids from courses)
      insert into enrolments (organisation_id, user_id, course_id, completed_at)
      select ${org}::uuid, p.id, c.ids[1 + (p.n * 7 + k) % ${COURSES}], case when k % 2 = 0 then now() end
      from (select id, row_number() over (order by id) as n from users) p, c,
        generate_series(1, ${COURSES_EACH}) k`);
    await db.execute(sql`insert into learner_activity (user_id, organisation_id, last_active_at)
      select id, organisation_id, now() from users`);
    const top = (
      await db.execute(sql`insert into org_units (organisation_id, kind, name)
        values (${org}::uuid, 'division', 'All') returning id`)
    ).rows as { id: string }[];
    everyUnit = { organisationId: org, units: [top[0].id] };
    await db.execute(sql`insert into org_units (organisation_id, kind, name, parent_id)
      select ${org}::uuid, 'team', 'Team ' || g, ${top[0].id}::uuid
      from generate_series(1, ${UNITS}) g`);
    await db.execute(sql`
      with u as (select array_agg(id) as ids from org_units where kind = 'team')
      insert into org_unit_members (organisation_id, org_unit_id, user_id)
      select ${org}::uuid, u.ids[1 + p.n % ${UNITS}], p.id
      from (select id, row_number() over (order by id) as n from users) p, u`);
    await db.execute(sql`analyze`);
    const rows = await db.execute(sql`select id from users order by email limit 50`);
    page = (rows.rows as { id: string }[]).map((row) => row.id);
  }, 120_000);

  afterAll(async () => {
    await client.close();
  });

  async function plansOf(read: () => Promise<unknown>): Promise<string[]> {
    sent.length = 0;
    await read();
    const reads = [...sent];
    return Promise.all(
      reads.map(async ({ text, params }) => {
        const { rows } = await client.query(`explain ${text}`, params);
        return JSON.stringify(rows);
      }),
    );
  }

  it.each([
    ['everyone', () => whole],
    ['a manager over the whole tree', () => everyUnit],
  ])('reads teams and learning in one statement each, by person, for %s', async (_who, scope) => {
    const teams = await plansOf(() => teamsOf(db, scope(), page));
    const learning = await plansOf(() => learningOf(db, scope(), page));

    expect(teams).toHaveLength(1);
    expect(learning).toHaveLength(1);
    expect(teams[0]).toContain('org_unit_members_user');
    expect(teams[0]).not.toContain('Seq Scan on org_unit_members');
    expect(learning[0]).toMatch(/enrolments_user_(course|enrolled)/);
    for (const table of ['enrolments', 'users', 'learner_activity', 'org_unit_members']) {
      expect(learning[0]).not.toContain(`Seq Scan on ${table}`);
    }
  });

  it('counts right at that size', async () => {
    const learning = await learningOf(db, everyUnit, page);
    expect(learning.size).toBe(page.length);
    for (const { given, done, lastActiveAt } of learning.values()) {
      expect({ given, done }).toEqual({ given: COURSES_EACH, done: COURSES_EACH / 2 });
      expect(lastActiveAt).toBeInstanceOf(Date);
    }
  });
});
