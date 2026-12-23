import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openRealPostgres, type RealPostgres } from '../../__tests__/real-postgres.js';

// These need TEST_POSTGRES_URL, a real Postgres whose user may create a database.
const url = process.env.TEST_POSTGRES_URL;
const PEOPLE = 6000;

describe.skipIf(!url)(
  'a rule for thousands of people, on real Postgres',
  { timeout: 300_000 },
  () => {
    let pg: RealPostgres;

    // A database of its own, that Postgres does not look at by itself: the test is about what it
    // knew of the tables when it last did.
    beforeAll(async () => {
      pg = await openRealPostgres(url ?? '', 'enrolment_rules_scale');
      for (const table of ['users', 'group_members', 'enrolments', 'enrolment_rules']) {
        await pg.pool.query(`alter table ${table} set (autovacuum_enabled = false)`);
      }
    });

    afterAll(async () => {
      await pg.close();
    });

    const idOf = async (insert: string, values: unknown[]): Promise<string> =>
      (await pg.pool.query<{ id: string }>(`${insert} returning id`, values)).rows[0].id;
    const timed = async (text: string, values: unknown[]): Promise<number> => {
      const started = performance.now();
      await pg.pool.query(text, values);
      return Math.round(performance.now() - started);
    };

    async function organisationOf(people: number) {
      const org = await idOf('insert into organisations (name) values ($1)', [`${people} people`]);
      const course = await idOf(
        `insert into courses (organisation_id, title) values ($1, 'A course')`,
        [org],
      );
      const group = await idOf(`insert into groups (organisation_id, name) values ($1, 'All')`, [
        org,
      ]);
      await pg.pool.query(
        `insert into users (organisation_id, email, status)
       select $1, n || '@example.test', 'active' from generate_series(1, $2::int) n`,
        [org, people],
      );
      await pg.pool.query(
        `insert into group_members (organisation_id, group_id, user_id)
       select $1, $2, id from users where organisation_id = $1`,
        [org, group],
      );
      const add = () =>
        timed(
          `insert into enrolment_rules (organisation_id, course_id, kind, group_id)
         values ($1, $2, 'group', $3)`,
          [org, course, group],
        );
      const drop = () => timed('delete from enrolment_rules where course_id = $1', [course]);
      const enrolled = async (): Promise<number> => {
        const { rows } = await pg.pool.query<{ people: number }>(
          `select count(*)::int as people from enrolments
         where course_id = $1 and removed_at is null`,
          [course],
        );
        return rows[0].people;
      };
      return { add, drop, enrolled };
    }

    it('gives a course back about as fast as it first gave it, when Postgres last saw one person', async () => {
      await (await organisationOf(1)).add();
      await pg.pool.query('analyze');
      const { add, drop, enrolled } = await organisationOf(PEOPLE);

      const first = await add();
      const removed = await drop();
      expect(await enrolled()).toBe(0);
      const back = await add();

      console.info(
        `${PEOPLE} people and a rule, in ms: ${JSON.stringify({ first, removed, back })}`,
      );
      expect(await enrolled()).toBe(PEOPLE);
      expect(Math.max(removed, back)).toBeLessThan(first * 2 + 500);
    });
  },
);
