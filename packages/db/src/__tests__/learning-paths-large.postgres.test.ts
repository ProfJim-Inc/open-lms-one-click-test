import { drizzle } from 'drizzle-orm/node-postgres';
import { type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openRealPostgres, type RealPostgres } from './real-postgres.js';
import { createAssignment, createPath, setPathCourses } from '../learning-paths/index.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';

const url = process.env.TEST_POSTGRES_URL;
const MANY = 20_000;
const COURSES = 5;
const FEW = 60;
const TABLES = ['users', 'courses', 'enrolments', 'learning_path_assignments'];

interface Customer {
  org: string;
  admin: string;
  path: string;
}

it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

// A new customer brings many people to an install that was small until now. Postgres has no
// statistics on them yet, and the connection still has its plans from the small tables. Each check
// of a foreign key then read through the people of the organisation, and giving the path took more
// than two minutes. The in-process Postgres checks keys without a plan, so it cannot show this.
describe.skipIf(!url)(`a path for ${MANY} people who are new, on real Postgres`, () => {
  let pg: RealPostgres;
  let client: PoolClient;
  // Its plans are its own, so that neither change is helped by what the other did.
  let ruleClient: PoolClient;
  let db: Database;
  let large: Customer;
  let ruled: Customer;

  const idOf = async (text: string, values: unknown[] = []): Promise<string> =>
    (await client.query<{ id: string }>(text, values)).rows[0].id;
  const count = async (text: string, org: string): Promise<number> =>
    (await client.query<{ n: number }>(`select count(*)::int as n ${text}`, [org])).rows[0].n;
  const newCourse = (org: string) =>
    idOf(
      'insert into courses (organisation_id, title) values ($1, gen_random_uuid()) returning id',
      [org],
    );
  const by = ({ org, admin }: Omit<Customer, 'path'>) => ({
    organisationId: org,
    id: admin,
    requestId: null,
  });
  const setCourses = (customer: Customer, courseIds: string[]) =>
    setPathCourses(db, by(customer), { pathId: customer.path, courseIds, mayEnrol: true });

  const newCustomer = async (people: number): Promise<Customer> => {
    const org = await idOf(
      'insert into organisations (name) values (gen_random_uuid()) returning id',
    );
    const add = `insert into users (organisation_id, email, status, deactivated_at)
      select $1, gen_random_uuid() || '@example.test', $2::text,
        case when $2::text = 'deactivated' then now() end
      from generate_series(1, $3::int) returning id`;
    const admin = await idOf(add, [org, 'deactivated', 1]);
    await client.query(add, [org, 'active', people]);
    const { id: path } = await createPath(db, by({ org, admin }), { title: 'Safety' });
    const customer = { org, admin, path };
    const courseIds: string[] = [];
    while (courseIds.length < COURSES) {
      courseIds.push(await newCourse(org));
    }
    await setCourses(customer, courseIds);
    return customer;
  };
  const give = (customer: Customer) =>
    createAssignment(db, by(customer), {
      pathId: customer.path,
      target: { kind: 'organisation' },
      due: { kind: 'none' },
    });
  let given: Promise<unknown> | undefined;
  /** Gives the path once, so that each test below also passes on its own. */
  const givenToAll = () => (given ??= give(large));
  const makeRule = async ({ org }: Customer) =>
    ruleClient.query(
      "insert into enrolment_rules (organisation_id, course_id, kind) values ($1, $2, 'organisation')",
      [org, await newCourse(org)],
    );
  /** The rows of people read so far, on any connection. */
  const peopleRead = async (): Promise<number> => {
    // The counts are sent on when this statement ends, so the next one sees them.
    await ruleClient.query('select pg_stat_force_next_flush()');
    const { rows } = await ruleClient.query<{ n: string }>(
      "select seq_tup_read + idx_tup_fetch as n from pg_stat_user_tables where relname = 'users'",
    );
    return Number(rows[0].n);
  };

  beforeAll(async () => {
    pg = await openRealPostgres(url ?? '', 'learning_paths_large');
    client = await pg.pool.connect();
    ruleClient = await pg.pool.connect();
    db = drizzle(client, { schema }) as unknown as Database;
    // Statistics that come in the middle would hide what this is about.
    for (const table of TABLES) {
      await client.query(`alter table ${table} set (autovacuum_enabled = false)`);
    }
    await give(await newCustomer(FEW));
    await client.query('analyze');
    const small = await newCustomer(FEW);
    await give(small);
    await makeRule(small);
    large = await newCustomer(MANY);
    ruled = await newCustomer(MANY);
  }, 60_000);

  afterAll(async () => {
    client.release();
    ruleClient.release();
    await pg.close();
  });

  // The rows are counted, not the time: without the fix this takes 11 seconds on a fast machine.
  it(
    'enrols them all with a rule, and reads each person a few times',
    { timeout: 60_000 },
    async () => {
      const before = await peopleRead();
      await makeRule(ruled);
      const read = (await peopleRead()) - before;
      console.info(`${read} people read for a rule on ${MANY}`);
      expect(read).toBeGreaterThanOrEqual(MANY);
      expect(read).toBeLessThan(MANY * 50);
      expect(
        await count('from enrolments where organisation_id = $1 and removed_at is null', ruled.org),
      ).toBe(MANY);
    },
  );

  // 4 to 8 seconds in CI, for 100,000 enrolments.
  it('gives it to them all within a minute', { timeout: 60_000 }, async () => {
    await givenToAll();
    expect(
      await count('from enrolments where organisation_id = $1 and removed_at is null', large.org),
    ).toBe(MANY * COURSES);
  });

  it('moves the due date of them all', { timeout: 60_000 }, async () => {
    await givenToAll();
    await client.query(
      "update learning_path_assignments set due_at = now() + interval '1 day' where path_id = $1",
      [large.path],
    );
    expect(
      await count(
        'from learning_path_learners where organisation_id = $1 and due_at is not null',
        large.org,
      ),
    ).toBe(MANY);
  });

  it('has nothing left to do then', { timeout: 60_000 }, async () => {
    await givenToAll();
    const { rows } = await client.query('select * from learning_paths_apply($1, null, null)', [
      large.org,
    ]);
    expect(rows).toEqual([{ added: 0, restored: 0, removed: 0, redated: 0 }]);
  });

  it('takes the courses from them all and gives another', { timeout: 60_000 }, async () => {
    await givenToAll();
    expect((await setCourses(large, [await newCourse(large.org)])).status).toBe('set');
    expect(
      await count('from enrolments where organisation_id = $1 and removed_at is null', large.org),
    ).toBe(MANY);
  });
});
