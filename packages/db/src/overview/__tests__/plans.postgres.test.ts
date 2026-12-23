import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openOwnDatabase, type OwnDatabase } from '../../__tests__/own-database.js';
import * as schema from '../../schema.js';
import { countCourseProgress } from '../../courses/progress-counts.js';
import { wholeOrganisation } from '../../unit-scope.js';
import { readOverview, type OverviewAsk } from '../read.js';
import { readLearningSummary } from '../summary.js';
import { countUnitProgress } from '../units.js';

// These need TEST_POSTGRES_URL, as CI sets it: plans are pinned on the planner that runs in use.
const url = process.env.TEST_POSTGRES_URL;

it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

const PEOPLE = 50_000;
const COURSES = 2_000;
const ENROLMENTS_EACH = 20;
const UNITS = 200;
// An answer is read at most once a minute per view; even so it must stay well under a second.
const BUDGET_MS = 1_500;
// The sign-in ids are unique across the server; a fresh prefix keeps a rerun clear of them.
const run = `plan-${crypto.randomUUID()}-`;

interface Statement {
  text: string;
  params: unknown[];
}

describe.skipIf(!url)(`the overview of one organisation of ${PEOPLE} people`, () => {
  let own: OwnDatabase;
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;
  const statements: Statement[] = [];
  let org: string;
  let someUnit: string;

  // One organisation, as an on-prem install usually has: its slice is the whole table.
  beforeAll(async () => {
    own = await openOwnDatabase(url ?? '', 'overview_plans');
    pool = new pg.Pool({ connectionString: own.url, max: 2 });
    const logger = {
      logQuery: (text: string, params: unknown[]) => statements.push({ text, params }),
    };
    db = drizzle(pool, { schema, logger });
    const seed = drizzle(pool, { schema });
    const [made] = await seed.insert(schema.organisations).values({ name: 'Plans' }).returning();
    org = made.id;
    await seed.execute(sql`
      insert into users (organisation_id, email, status, external_id, deactivated_at, created_at)
      select ${org}::uuid, 'plan' || g || '@big.test',
        case when g % 50 = 0 then 'deactivated' when g % 10 = 0 then 'invited' else 'active' end,
        case when g % 10 = 0 and g % 50 <> 0 then null else ${run}::text || g end,
        case when g % 50 = 0 then now() end,
        now() - (g % 365) * interval '1 day'
      from generate_series(1, ${PEOPLE}) g`);
    await seed.execute(sql`
      insert into courses (organisation_id, title, published, kind, content_url, completion_rule)
      select ${org}::uuid, 'Plan course ' || g, g % 10 <> 0, 'link', 'https://example.test/' || g,
        'on_confirm'
      from generate_series(1, ${COURSES}) g`);
    await seed.execute(sql`
      with c as (select array_agg(id order by id) as ids from courses where organisation_id = ${org}),
      e as (
        select u.id as user_id, (u.r * ${ENROLMENTS_EACH} + k) as n
        from (select id, row_number() over (order by id) as r
              from users where organisation_id = ${org}) u
        cross join generate_series(1, ${ENROLMENTS_EACH}) k
      )
      insert into enrolments (organisation_id, user_id, course_id, created_at, completed_at, removed_at)
      select ${org}::uuid, e.user_id, c.ids[1 + e.n % ${COURSES}],
        now() - (e.n * 37 % 365) * interval '1 day',
        case when e.n % 3 = 0 then now() - (e.n * 11 % 300) * interval '1 day' end,
        case when e.n % 40 = 0 then now() end
      from e, c`);
    await seed.execute(sql`
      insert into learner_activity (user_id, organisation_id, last_active_at)
      select id, organisation_id, now() - (abs(hashtext(id::text)) % 365) * interval '1 day'
      from users where organisation_id = ${org} and status = 'active'`);
    await seed.execute(sql`
      insert into org_units (organisation_id, kind, name)
      select ${org}::uuid, 'team', 'Plan unit ' || g from generate_series(1, ${UNITS}) g`);
    await seed.execute(sql`
      insert into org_unit_members (org_unit_id, user_id, organisation_id)
      select u.id, p.id, ${org}::uuid
      from (select id, row_number() over (order by id) as r from users where organisation_id = ${org}) p
      join (select id, row_number() over (order by id) as r from org_units where organisation_id = ${org}) u
        on u.r = p.r % ${UNITS} + 1`);
    const [unit] = (
      await seed.execute(sql`select id from org_units where organisation_id = ${org} limit 1`)
    ).rows as { id: string }[];
    someUnit = unit.id;
    // The visibility map too, or index-only reads would be priced as if each row were fetched.
    await seed.execute(sql`vacuum analyze`);
  }, 600_000);

  afterAll(async () => {
    await pool.end();
    await own.drop();
  });

  const whole = (): OverviewAsk => ({
    organisationId: org,
    days: 30,
    people: { organisationId: org, units: 'all' },
    learning: { organisationId: org, units: 'all' },
    courses: true,
  });

  // Every statement a read sends, each with the plan Postgres picks for it.
  const plansOf = (ask: OverviewAsk) => plansWhile(() => readOverview(db, ask));

  async function plansWhile(read: () => Promise<unknown>) {
    statements.length = 0;
    const started = performance.now();
    await read();
    const elapsed = performance.now() - started;
    const reads = statements.filter(({ text }) => text.trimStart().startsWith('select'));
    const plans = await Promise.all(
      reads.map(async ({ text, params }) => {
        const { rows } = await pool.query(`explain ${text}`, params);
        return {
          text,
          plan: rows.map((row: Record<string, string>) => row['QUERY PLAN']).join('\n'),
        };
      }),
    );
    return { elapsed, plans };
  }

  /** The quickest of three reads. A busy machine slows one of them, a slow query all three. */
  async function quickest(read: () => Promise<unknown>) {
    const tries = [await plansWhile(read), await plansWhile(read), await plansWhile(read)];
    return tries.reduce((best, one) => (one.elapsed < best.elapsed ? one : best));
  }

  const planReading = (plans: { text: string; plan: string }[], fragment: string) => {
    const found = plans.find(({ text }) => text.includes(fragment));
    expect(found, fragment).toBeDefined();
    return found?.plan ?? '';
  };

  it('answers the whole organisation inside the budget', async () => {
    const { elapsed } = await quickest(() => readOverview(db, whole()));
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });

  it('reads enrolments of a period through their index, not the whole table', async () => {
    const { plans } = await plansOf(whole());
    expect(planReading(plans, '"enrolments"."created_at" >=')).toContain('enrolments_org_enrolled');
    expect(planReading(plans, '"enrolments"."completed_at" >=')).toContain(
      'enrolments_org_completed',
    );
  });

  it('reads active learners through their index', async () => {
    const { plans } = await plansOf(whole());
    expect(planReading(plans, '"learner_activity"')).toContain('learner_activity_org_last_active');
  });

  it('never reads attempts, and never sorts', async () => {
    const { plans } = await plansOf(whole());
    for (const { plan } of plans) {
      expect(plan).not.toContain('attempts');
      expect(plan).not.toMatch(/\bSort\b/);
    }
  });

  it('answers a manager of one unit inside the budget, from the unit inward', async () => {
    const one = { organisationId: org, units: [someUnit] };
    const ask: OverviewAsk = { organisationId: org, days: 30, people: one, learning: one };
    const { elapsed, plans } = await quickest(() => readOverview(db, ask));
    expect(elapsed).toBeLessThan(BUDGET_MS);
    for (const fragment of [
      '"users"."status" = ',
      '"enrolments"."removed_at" is null',
      '"enrolments"."created_at" >=',
    ]) {
      expect(planReading(plans, fragment)).not.toContain('Seq Scan on org_unit_members');
    }
  });

  it('counts the learners of a full page of courses through the index of standing ones', async () => {
    const page = await pool.query('select id from courses order by title limit 100');
    const ids = page.rows.map((row: { id: string }) => row.id);
    const read = () => countCourseProgress(db, wholeOrganisation(org), ids);
    const { elapsed, plans } = await quickest(read);
    expect(elapsed).toBeLessThan(BUDGET_MS);
    expect(planReading(plans, 'group by "enrolments"."course_id"')).toContain(
      'enrolments_org_standing',
    );
  });

  it.each([7, 90])('reads the days of %i days and those before inside the budget', async (days) => {
    const read = () => readLearningSummary(db, { scope: wholeOrganisation(org), days });
    const { elapsed, plans } = await quickest(read);
    expect(elapsed).toBeLessThan(BUDGET_MS);
    expect(plans.filter(({ text }) => text.includes('group by 1'))).toHaveLength(2);
  });

  it('counts a page of units inside the budget', async () => {
    const page = await pool.query('select id from org_units order by name limit 100');
    const ids = page.rows.map((row: { id: string }) => row.id);
    const read = () => countUnitProgress(db, wholeOrganisation(org), ids);
    const { elapsed } = await quickest(read);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });
});
