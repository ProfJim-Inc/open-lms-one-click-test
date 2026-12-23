import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unnamed } from './course-seeds.js';
import { policy } from './people.js';
import { openRealPostgres, type RealPostgres } from './real-postgres.js';
import { deleteCourse, enrol, removeEnrolment } from '../courses/index.js';
import { faultOf } from '../db-fault.js';
import { deleteGroup } from '../groups/index.js';
import { deleteScimPerson } from '../people/scim.js';
import {
  createEnrolmentRule,
  deleteEnrolmentRule,
  type RuleTarget,
} from '../enrolment-rules/index.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';

const { courses, groups, organisations, orgUnits, users } = schema;

// The in-process database has one connection, so it cannot run two writers at once. These need
// TEST_POSTGRES_URL, a real Postgres whose user may create a database; without it they are skipped.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 20;
const MANY = 20_000;
const NOTHING = { enrolled: 0, restored: 0, removed: 0 };
const EVERYONE: RuleTarget = { kind: 'organisation' };

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)(
  'enrolment rules under two writers at once, on real Postgres',
  { timeout: 180_000 },
  () => {
    let pg: RealPostgres;
    let db: Database;
    let org: string;
    let course: string;

    beforeAll(async () => {
      pg = await openRealPostgres(url ?? '', 'enrolment_rules_races');
      db = pg.db as unknown as Database;
    });

    afterAll(async () => {
      await pg.close();
    });

    const name = () => crypto.randomUUID();
    const actor = () => ({ id: null, organisationId: org, requestId: null });
    const one = async <Row>(text: string, values: unknown[] = []): Promise<Row> =>
      (await pg.pool.query(text, values)).rows[0] as Row;

    // Every test gets an organisation and a course of its own: nothing waits for another test's lock.
    const fresh = async (): Promise<void> => {
      [{ id: org }] = await pg.db.insert(organisations).values({ name: name() }).returning();
      course = await newCourse();
    };
    const newCourse = async (): Promise<string> =>
      (await pg.db.insert(courses).values({ organisationId: org, title: name() }).returning())[0]
        .id;
    const newPerson = async (): Promise<string> =>
      (
        await pg.db
          .insert(users)
          .values({ organisationId: org, email: `${name()}@example.test`, status: 'active' })
          .returning()
      )[0].id;
    const newGroup = async (): Promise<string> =>
      (await pg.db.insert(groups).values({ organisationId: org, name: name() }).returning())[0].id;
    const newUnit = async (parentId?: string): Promise<string> =>
      (
        await pg.db
          .insert(orgUnits)
          .values({ organisationId: org, kind: 'team', name: name(), parentId })
          .returning()
      )[0].id;

    const join = (groupId: string, userId: string) =>
      pg.pool.query(
        'insert into group_members (organisation_id, group_id, user_id) values ($1, $2, $3)',
        [org, groupId, userId],
      );
    const leave = (groupId: string, userId: string) =>
      pg.pool.query('delete from group_members where group_id = $1 and user_id = $2', [
        groupId,
        userId,
      ]);
    const place = (orgUnitId: string, userId: string) =>
      pg.pool.query(
        'insert into org_unit_members (organisation_id, org_unit_id, user_id) values ($1, $2, $3)',
        [org, orgUnitId, userId],
      );
    const rule = (target: RuleTarget, courseId = course) =>
      createEnrolmentRule(db, actor(), { courseId, target });
    const ofGroup = (groupId: string): RuleTarget => ({ kind: 'group', groupId });

    const standing = async (courseId = course): Promise<string[]> =>
      (
        await pg.pool.query<{ user_id: string }>(
          'select user_id from enrolments where course_id = $1 and removed_at is null order by 1',
          [courseId],
        )
      ).rows.map((row) => row.user_id);
    const sorted = (ids: string[]) => [...ids].sort();

    // What an apply of every rule would still change: all zero when no change was missed.
    const owed = () =>
      one<typeof NOTHING>(
        'select enrolled, restored, removed from enrolment_rules_apply($1, null, null)',
        [org],
      );

    it('enrols every member when a rule is created while they are being added', async () => {
      await fresh();
      for (let round = 0; round < ROUNDS; round += 1) {
        const group = await newGroup();
        const onCourse = await newCourse();
        const people = await Promise.all(Array.from({ length: 6 }, newPerson));

        await Promise.all([
          rule(ofGroup(group), onCourse),
          ...people.map((userId) => join(group, userId)),
        ]);

        expect(await standing(onCourse)).toEqual(sorted(people));
      }
      expect(await owed()).toEqual(NOTHING);
    });

    it('leaves nobody enrolled when a rule is deleted while members are being added', async () => {
      await fresh();
      for (let round = 0; round < ROUNDS; round += 1) {
        const group = await newGroup();
        const onCourse = await newCourse();
        const saved = await rule(ofGroup(group), onCourse);
        const ruleId = 'rule' in saved ? saved.rule.id : '';
        const people = await Promise.all(Array.from({ length: 6 }, newPerson));

        await Promise.all([
          deleteEnrolmentRule(db, actor(), { courseId: onCourse, ruleId }),
          ...people.map((userId) => join(group, userId)),
        ]);

        expect(await standing(onCourse)).toEqual([]);
      }
      expect(await owed()).toEqual(NOTHING);
    });

    it('keeps a person both rules cover when one rule is created while the other is deleted', async () => {
      await fresh();
      for (let round = 0; round < ROUNDS; round += 1) {
        const [staying, going] = [await newGroup(), await newGroup()];
        const onCourse = await newCourse();
        const [both, onlyGoing] = [await newPerson(), await newPerson()];
        await Promise.all([join(staying, both), join(going, both), join(going, onlyGoing)]);
        const saved = await rule(ofGroup(going), onCourse);
        const ruleId = 'rule' in saved ? saved.rule.id : '';

        await Promise.all([
          rule(ofGroup(staying), onCourse),
          deleteEnrolmentRule(db, actor(), { courseId: onCourse, ruleId }),
        ]);

        expect(await standing(onCourse)).toEqual([both]);
      }
      expect(await owed()).toEqual(NOTHING);
    });

    it('keeps a person enrolled who leaves one group as they join another with a rule', async () => {
      await fresh();
      const [from, to] = [await newGroup(), await newGroup()];
      await rule(ofGroup(from));
      await rule(ofGroup(to));
      for (let round = 0; round < ROUNDS; round += 1) {
        const mover = await newPerson();
        await join(from, mover);

        await Promise.all([leave(from, mover), join(to, mover)]);

        expect(await standing()).toContain(mover);
      }
      expect(await owed()).toEqual(NOTHING);
    });

    it('makes one rule when the same rule is asked for twice at once', async () => {
      await fresh();
      for (let round = 0; round < ROUNDS; round += 1) {
        const group = await newGroup();
        await join(group, await newPerson());

        const saved = await Promise.all([rule(ofGroup(group)), rule(ofGroup(group))]);

        expect(saved.map((result) => result.status).sort()).toEqual(['created', 'exists']);
        expect(new Set(saved.map((result) => ('rule' in result ? result.rule.id : ''))).size).toBe(
          1,
        );
      }
      expect(await owed()).toEqual(NOTHING);
      expect(
        await one<{ records: number }>(
          "select count(*)::int as records from audit_events where action = 'enrolment_rule.created' and target_id = $1",
          [course],
        ),
      ).toEqual({ records: ROUNDS });
    });

    // The tests above leave the order to the pool. These hold one writer open until the other waits.
    const heldOpen = async (first: string, values: unknown[]) => {
      const client = await pg.pool.connect();
      await client.query('begin');
      await client.query(first, values);
      return {
        commit: async () => {
          await client.query('commit');
          client.release();
        },
      };
    };
    const waiting = async (): Promise<number> =>
      (
        await one<{ waiting: number }>(
          `select count(*)::int as waiting from pg_stat_activity
         where datname = current_database() and wait_event_type = 'Lock'`,
        )
      ).waiting;
    const untilWaiting = async (): Promise<void> => {
      for (let tries = 0; (await waiting()) === 0; tries += 1) {
        if (tries > 200) {
          throw new Error('the second writer never waited');
        }
        await new Promise((done) => setTimeout(done, 10));
      }
    };

    it('enrols a member whose join is open when the rule is created, once it commits', async () => {
      await fresh();
      const group = await newGroup();
      const member = await newPerson();
      const open = await heldOpen(
        'insert into group_members (organisation_id, group_id, user_id) values ($1, $2, $3)',
        [org, group, member],
      );

      const creating = rule(ofGroup(group));
      await untilWaiting();
      await open.commit();
      await creating;

      expect(await standing()).toEqual([member]);
      expect(await owed()).toEqual(NOTHING);
    });

    it('enrols a member who joins while the rule is being created, once it commits', async () => {
      await fresh();
      const group = await newGroup();
      const member = await newPerson();
      const open = await heldOpen(
        `insert into enrolment_rules (organisation_id, course_id, kind, group_id)
       values ($1, $2, 'group', $3)`,
        [org, course, group],
      );

      const joining = join(group, member);
      await untilWaiting();
      await open.commit();
      await joining;

      expect(await standing()).toEqual([member]);
      expect(await owed()).toEqual(NOTHING);
    });

    it('keeps a hand enrolment made while the person is leaving the group', async () => {
      await fresh();
      const group = await newGroup();
      const member = await newPerson();
      await join(group, member);
      await rule(ofGroup(group));
      const open = await heldOpen(
        'delete from group_members where group_id = $1 and user_id = $2',
        [group, member],
      );

      const enrolling = enrol(db, { organisationId: org, courseId: course, userId: member });
      await untilWaiting();
      await open.commit();
      await enrolling;

      expect(await standing()).toEqual([member]);
      expect(await owed()).toEqual(NOTHING);
    });

    it('keeps a person who is being enrolled by hand when the rule lets go of them', async () => {
      await fresh();
      const group = await newGroup();
      await rule(ofGroup(group));
      const kept = await newPerson();
      await join(group, kept);
      const open = await heldOpen(
        'update enrolments set by_hand = true where user_id = $1 and course_id = $2',
        [kept, course],
      );

      const leaving = leave(group, kept);
      await untilWaiting();
      await open.commit();
      await leaving;

      expect(await standing()).toEqual([kept]);
    });

    it('leaves by hand a person who is being enrolled by hand again when a rule wants them back', async () => {
      await fresh();
      const group = await newGroup();
      const person = await newPerson();
      await join(group, person);
      await enrol(db, { organisationId: org, courseId: course, userId: person });
      await removeEnrolment(db, { organisationId: org, courseId: course, userId: person });
      const open = await heldOpen(
        'update enrolments set removed_at = null, by_hand = true where user_id = $1 and course_id = $2',
        [person, course],
      );

      const creating = rule(ofGroup(group));
      await untilWaiting();
      await open.commit();
      await creating;
      await leave(group, person);

      expect(await standing()).toEqual([person]);
    });

    it('answers the rule, or makes it again, when the same rule is deleted as it is asked for', async () => {
      await fresh();
      const group = await newGroup();
      const saved = await rule(ofGroup(group));
      const ruleId = 'rule' in saved ? saved.rule.id : '';
      const open = await heldOpen('delete from enrolment_rules where id = $1', [ruleId]);

      const again = rule(ofGroup(group));
      await untilWaiting();
      await open.commit();

      expect(await again).toMatchObject({ status: 'created' });
      expect(await owed()).toEqual(NOTHING);
    });

    it('refuses at once to delete a group a rule uses, without waiting for an apply', async () => {
      await fresh();
      const group = await newGroup();
      await join(group, await newPerson());
      await rule(ofGroup(group));
      const open = await heldOpen('select enrolment_rules_lock($1)', [org]);
      try {
        const started = Date.now();

        expect(await deleteGroup(db, org, group)).toBe('in_use');
        expect(Date.now() - started).toBeLessThan(2_000);
      } finally {
        await open.commit();
      }
    });

    it('waits for a group a directory sync is editing without holding up the rules of everyone', async () => {
      await fresh();
      const group = await newGroup();
      const leaver = await newPerson();
      await pg.pool.query(
        "insert into group_members (organisation_id, group_id, user_id, source) values ($1, $2, $3, 'scim')",
        [org, group, leaver],
      );
      const open = await heldOpen('select id from groups where id = $1 for update', [group]);
      const token = {
        type: 'scim_token',
        id: name(),
        organisationId: org,
        requestId: null,
      } as const;

      const removing = deleteScimPerson(db, token, policy('people'), leaver);
      await untilWaiting();
      // The edit that holds the group takes this lock next: held by the removal, it is a deadlock.
      await pg.pool.query('select enrolment_rules_lock($1)', [org]);
      await open.commit();
      await removing;

      expect(
        await one<{ members: number }>(
          'select count(*)::int as members from group_members where group_id = $1',
          [group],
        ),
      ).toEqual({ members: 0 });
    });

    it('enrols a person placed in a unit while the unit is moved under one with a rule', async () => {
      await fresh();
      const top = await newUnit();
      await rule({ kind: 'unit', orgUnitId: top, includeDescendants: true });
      for (let round = 0; round < ROUNDS; round += 1) {
        const moved = await newUnit();
        const [already, arriving] = [await newPerson(), await newPerson()];
        await place(moved, already);

        await Promise.all([
          pg.pool.query('update org_units set parent_id = $1 where id = $2', [top, moved]),
          place(moved, arriving),
        ]);

        expect(await standing()).toEqual(expect.arrayContaining([already, arriving]));
      }
      expect(await owed()).toEqual(NOTHING);
    });

    it('takes the course away when it is removed by hand while the person leaves the group', async () => {
      await fresh();
      const group = await newGroup();
      await rule(ofGroup(group));
      for (let round = 0; round < ROUNDS; round += 1) {
        const leaver = await newPerson();
        await join(group, leaver);
        if (round % 2 === 1) {
          await enrol(db, { organisationId: org, courseId: course, userId: leaver });
        }

        await Promise.all([
          removeEnrolment(db, { organisationId: org, courseId: course, userId: leaver }),
          leave(group, leaver),
        ]);

        expect(await standing()).not.toContain(leaver);
      }
      expect(await owed()).toEqual(NOTHING);
    });

    it('keeps a person enrolled by hand while the rule that covered them lets go', async () => {
      await fresh();
      const group = await newGroup();
      await rule(ofGroup(group));
      for (let round = 0; round < ROUNDS; round += 1) {
        const kept = await newPerson();
        await join(group, kept);

        await Promise.all([
          enrol(db, { organisationId: org, courseId: course, userId: kept }),
          leave(group, kept),
        ]);

        expect(await standing()).toContain(kept);
      }
      expect(await owed()).toEqual(NOTHING);
    });

    it('lets a course be deleted while a person joins the group its rule names, without a deadlock', async () => {
      await fresh();
      for (let round = 0; round < ROUNDS; round += 1) {
        const group = await newGroup();
        const doomed = await newCourse();
        await rule(ofGroup(group), doomed);
        const joiner = await newPerson();

        const [deleted] = await Promise.all([
          deleteCourse(db, unnamed(org), doomed),
          join(group, joiner),
        ]);

        // Either the person got in first and the course stays, or the course went first.
        expect(await standing(doomed)).toEqual(deleted === 'deleted' ? [] : [joiner]);
        expect(['deleted', 'has_enrolments']).toContain(deleted);
      }
      expect(await owed()).toEqual(NOTHING);
    });

    it('fails a transaction on an old snapshot instead of letting it miss a rule', async () => {
      await fresh();
      const group = await newGroup();
      const late = await newPerson();
      const client = await pg.pool.connect();
      try {
        await client.query('begin isolation level repeatable read');
        await client.query('select count(*) from enrolment_rules');
        await rule(ofGroup(group));

        const failure: unknown = await client
          .query(
            'insert into group_members (organisation_id, group_id, user_id) values ($1, $2, $3)',
            [org, group, late],
          )
          .then(
            () => undefined,
            (err: unknown) => err,
          );

        expect(faultOf(failure).code).toBe('40001');
      } finally {
        await client.query('rollback');
        client.release();
      }
      expect(await standing()).toEqual([]);
      expect(await owed()).toEqual(NOTHING);
    });

    it('gives up after five seconds, with the lock-wait code, behind a long apply', async () => {
      await fresh();
      const group = await newGroup();
      const waiting = await newPerson();
      const client = await pg.pool.connect();
      try {
        await client.query('begin');
        await client.query('select enrolment_rules_lock($1)', [org]);
        const started = Date.now();

        const failure: unknown = await join(group, waiting).then(
          () => undefined,
          (err: unknown) => err,
        );

        expect(faultOf(failure).code).toBe('55P03');
        expect(Date.now() - started).toBeGreaterThanOrEqual(4_500);
        expect(Date.now() - started).toBeLessThan(15_000);
      } finally {
        await client.query('rollback');
        client.release();
      }
      await join(group, waiting);
      expect(await owed()).toEqual(NOTHING);
    });

    describe(`with ${MANY} people`, () => {
      let big: string;

      const took: Record<string, number> = {};

      beforeAll(async () => {
        await fresh();
        big = await newGroup();
        const unit = await newUnit();
        const timed = async (step: string, text: string, values: unknown[] = []) => {
          const started = Date.now();
          await pg.pool.query(text, values);
          took[step] = Date.now() - started;
        };
        await timed(
          'people',
          `insert into users (organisation_id, email, status)
         select $1, 'p' || n || '-' || $2 || '@example.test', 'active' from generate_series(1, $3) n`,
          [org, name(), MANY],
        );
        // Or a connection may keep its plan from when there were few people, and read all of them to
        // check the person of each membership: most of a minute, in the foreign key and not a rule.
        await timed('analyze users', 'analyze users');
        await timed(
          'group',
          `insert into group_members (organisation_id, group_id, user_id)
         select $1, $2, id from users where organisation_id = $1`,
          [org, big],
        );
        await timed(
          'unit',
          `insert into org_unit_members (organisation_id, org_unit_id, user_id)
         select $1, $2, id from users where organisation_id = $1`,
          [org, unit],
        );
        await timed('analyze', 'analyze');
        console.info(`${MANY} people, in ms: ${JSON.stringify(took)}`);
      }, 180_000);

      // The runner prints how long a slow test took: these two are the numbers the limits rest on.
      it('enrols them all with one rule, in one statement, within the time a request may take', async () => {
        const started = Date.now();

        await rule(EVERYONE);

        expect(Date.now() - started).toBeLessThan(30_000);
        expect(await standing()).toHaveLength(MANY);
      });

      it('takes the course from them all when the rule is deleted, and gives it back the same rows', async () => {
        const second = await newCourse();
        const saved = await rule(ofGroup(big), second);
        const ruleId = 'rule' in saved ? saved.rule.id : '';
        const before = await one<{ first: string }>(
          'select min(id::text) as first from enrolments where course_id = $1',
          [second],
        );

        await deleteEnrolmentRule(db, actor(), { courseId: second, ruleId });
        expect(await standing(second)).toEqual([]);
        await rule(ofGroup(big), second);

        expect(await standing(second)).toHaveLength(MANY);
        expect(
          await one(
            'select min(id::text) as first, count(*)::int as rows from enrolments where course_id = $1',
            [second],
          ),
        ).toEqual({ first: before.first, rows: MANY });
      });

      it('takes the course from everyone and gives it back about as fast as it first enrolled them', async () => {
        const course = await newCourse();
        const timed = async <T>(run: () => Promise<T>): Promise<[number, T]> => {
          const started = Date.now();
          const result = await run();
          return [Date.now() - started, result];
        };
        const make = () => timed(() => rule(EVERYONE, course));
        const [enrolled, saved] = await make();
        // As Postgres does by itself after a while: its figures then say that nobody lost a course.
        await pg.pool.query('analyze');
        const removed: number[] = [];
        const back: number[] = [];
        let ruleId = 'rule' in saved ? saved.rule.id : '';

        for (let round = 0; round < 3; round += 1) {
          const [gone] = await timed(() =>
            deleteEnrolmentRule(db, actor(), { courseId: course, ruleId }),
          );
          expect(await standing(course)).toEqual([]);
          const [again, made] = await make();
          ruleId = 'rule' in made ? made.rule.id : '';
          removed.push(gone);
          back.push(again);
        }

        console.info(`${MANY} people, in ms: ${JSON.stringify({ enrolled, removed, back })}`);
        expect(await standing(course)).toHaveLength(MANY);
        expect(Math.max(...removed, ...back)).toBeLessThan(enrolled * 4 + 1000);
      });

      it('reads only one person through the indexes when one person joins a group', async () => {
        const [{ id: someone }] = (
          await pg.pool.query<{ id: string }>(
            'select id from users where organisation_id = $1 limit 1',
            [org],
          )
        ).rows;
        const plan = (
          await pg.pool.query<{ 'QUERY PLAN': string }>(
            `explain select distinct m.user_id, m.course_id from enrolment_rule_matches m
           where m.organisation_id = '${org}' and m.user_id = any ('{${someone}}'::uuid[])`,
          )
        ).rows
          .map((row) => row['QUERY PLAN'])
          .join('\n');

        expect(plan).not.toMatch(/Seq Scan on (users|group_members|org_unit_members)/);
      });

      it('applies one person joining a group in a fraction of the time of the whole', async () => {
        const group = await newGroup();
        await rule(ofGroup(group), await newCourse());
        const [{ id: someone }] = (
          await pg.pool.query<{ id: string }>(
            'select id from users where organisation_id = $1 limit 1',
            [org],
          )
        ).rows;
        const started = Date.now();

        await join(group, someone);

        expect(Date.now() - started).toBeLessThan(1_000);
        expect(await owed()).toEqual(NOTHING);
      });
    });
  },
);
