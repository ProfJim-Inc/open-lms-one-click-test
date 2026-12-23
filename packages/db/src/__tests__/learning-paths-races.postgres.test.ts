import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openRealPostgres, type RealPostgres } from './real-postgres.js';
import { deleteCourse, enrol } from '../courses/index.js';
import {
  changeAssignmentDue,
  createAssignment,
  createPath,
  deleteAssignment,
  deletePath,
  setPathCourses,
  type AssignmentTargetValues,
} from '../learning-paths/index.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';

const { courses, groups, organisations, users } = schema;

// These need TEST_POSTGRES_URL: the in-process database has one connection, so no two writers.
const url = process.env.TEST_POSTGRES_URL;
const ROUNDS = 20;
const SETTLED = { added: 0, restored: 0, removed: 0, redated: 0 };
const EVERYONE: AssignmentTargetValues = { kind: 'organisation' };

it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)(
  'learning paths under two writers at once, on real Postgres',
  { timeout: 180_000 },
  () => {
    let pg: RealPostgres;
    let db: Database;
    let org: string;
    let admin: string;

    beforeAll(async () => {
      pg = await openRealPostgres(url ?? '', 'learning_paths_races');
      db = pg.db as unknown as Database;
    });

    afterAll(async () => {
      await pg.close();
    });

    // Every test gets an organisation of its own: nothing waits for another test's lock.
    beforeEach(async () => {
      [{ id: org }] = await pg.db.insert(organisations).values({ name: name() }).returning();
      // Deactivated, so a path given to everyone does not cover the person who gives it.
      admin = await newPerson('deactivated');
    });

    const name = () => crypto.randomUUID();
    const actor = () => ({ organisationId: org, id: admin, requestId: null });
    const newCourse = async (): Promise<string> =>
      (await pg.db.insert(courses).values({ organisationId: org, title: name() }).returning())[0]
        .id;
    const newGroup = async (): Promise<string> =>
      (await pg.db.insert(groups).values({ organisationId: org, name: name() }).returning())[0].id;
    const newPerson = async (status: 'active' | 'deactivated' = 'active'): Promise<string> => {
      const deactivatedAt = status === 'deactivated' ? new Date() : null;
      const values = { organisationId: org, email: `${name()}@example.test`, deactivatedAt };
      const [made] = await pg.db
        .insert(users)
        .values({ ...values, status })
        .returning();
      return made.id;
    };
    const newPath = async (courseIds: string[]): Promise<string> => {
      const { id } = await createPath(db, actor(), { title: name() });
      await setCourses(id, courseIds);
      return id;
    };
    const setCourses = (pathId: string, courseIds: string[]) =>
      setPathCourses(db, actor(), { pathId, courseIds, mayEnrol: true });
    const assign = (pathId: string, target: AssignmentTargetValues) =>
      createAssignment(db, actor(), { pathId, target, due: { kind: 'none' } });
    const join = (groupId: string, userId: string) =>
      pg.pool.query(
        'insert into group_members (organisation_id, group_id, user_id) values ($1, $2, $3)',
        [org, groupId, userId],
      );

    const idsOf = async (text: string, id: string): Promise<string[]> =>
      (await pg.pool.query<{ id: string }>(text, [id])).rows.map((row) => row.id);
    const onPath = (id: string) =>
      idsOf(
        'select user_id as id from learning_path_learners where path_id = $1 and removed_at is null order by 1',
        id,
      );
    const onCourse = (id: string) =>
      idsOf(
        'select user_id as id from enrolments where course_id = $1 and removed_at is null order by 1',
        id,
      );

    // What applying everything again would still change: nothing, when no change was missed.
    const expectSettled = async (): Promise<void> => {
      const paths = await pg.pool.query('select * from learning_paths_apply($1, null, null)', [
        org,
      ]);
      const rules = await pg.pool.query(
        'select enrolled, restored, removed from enrolment_rules_apply($1, null, null)',
        [org],
      );
      expect(paths.rows).toEqual([SETTLED]);
      expect(rules.rows).toEqual([{ enrolled: 0, restored: 0, removed: 0 }]);
    };

    it('covers every member of a group that is given a path while they are being added', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const [group, course] = [await newGroup(), await newCourse()];
        const path = await newPath([course]);
        const people = (await Promise.all(Array.from({ length: 6 }, () => newPerson()))).sort();

        await Promise.all([
          assign(path, { kind: 'group', groupId: group }),
          ...people.map((userId) => join(group, userId)),
        ]);

        expect(await onPath(path)).toEqual(people);
        expect(await onCourse(course)).toEqual(people);
      }
      await expectSettled();
    });

    it('is taken from a group while people join it, and nobody is left on it', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const group = await newGroup();
        const path = await newPath([await newCourse()]);
        const people = await Promise.all(Array.from({ length: 6 }, () => newPerson()));
        const given = await assign(path, { kind: 'group', groupId: group });
        const assignmentId = 'assignment' in given ? given.assignment.id : '';

        const [gone] = await Promise.all([
          deleteAssignment(db, actor(), { pathId: path, assignmentId }),
          ...people.map((userId) => join(group, userId)),
        ]);

        expect(gone).toBe('deleted');
        expect(await onPath(path)).toEqual([]);
      }
      await expectSettled();
    });

    it('gets a new due date and is taken away at once, and neither fails', async () => {
      const group = await newGroup();
      await Promise.all(Array.from({ length: 6 }, async () => join(group, await newPerson())));
      const path = await newPath([await newCourse()]);
      for (let round = 0; round < ROUNDS; round += 1) {
        const given = await assign(path, { kind: 'group', groupId: group });
        const assignmentId = 'assignment' in given ? given.assignment.id : '';
        const target = { pathId: path, assignmentId };

        const [redated, gone] = await Promise.all([
          changeAssignmentDue(db, actor(), { ...target, due: { kind: 'relative', days: 30 } }),
          deleteAssignment(db, actor(), target),
        ]);

        expect(['changed', 'not_found']).toContain(redated.status);
        expect(gone).toBe('deleted');
        expect(await onPath(path)).toEqual([]);
      }
      await expectSettled();
    });

    it('makes one assignment when the same is asked for twice at once', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const path = await newPath([]);
        const saved = await Promise.all([assign(path, EVERYONE), assign(path, EVERYONE)]);
        expect(saved.map((result) => result.status).sort()).toEqual(['created', 'exists']);
      }
    });

    it('leaves the courses of one of two changes made at once, whole, and people in those', async () => {
      const [a, b, c] = [await newCourse(), await newCourse(), await newCourse()];
      const path = await newPath([a]);
      const person = await newPerson();
      await assign(path, EVERYONE);
      for (let round = 0; round < ROUNDS; round += 1) {
        await Promise.all([setCourses(path, [b, a]), setCourses(path, [c, b])]);

        const now = await idsOf(
          'select course_id as id from learning_path_courses where path_id = $1 order by position',
          path,
        );
        expect([[b, a].join(), [c, b].join()]).toContain(now.join());
        for (const course of [a, b, c]) {
          expect(await onCourse(course)).toEqual(now.includes(course) ? [person] : []);
        }
      }
      await expectSettled();
    });

    it('lets a person be deleted while a path is given to everyone', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const [stays, goes] = [await newPerson(), await newPerson()];
        const path = await newPath([await newCourse()]);

        await Promise.all([
          assign(path, EVERYONE),
          pg.pool.query('delete from users where id = $1', [goes]),
        ]);

        const covered = await onPath(path);
        expect(covered).toContain(stays);
        expect(covered).not.toContain(goes);
      }
      await expectSettled();
    });

    // The tests above leave the order to the pool. These hold one writer open until the other waits.
    const inOrder = async <Result>(
      text: string,
      values: unknown[],
      second: () => Promise<Result>,
    ): Promise<Result> => {
      const client = await pg.pool.connect();
      let committed = false;
      try {
        await client.query('begin');
        await client.query(text, values);
        const answer = second();
        // Its failure is reported by the await below, or comes after the one that is reported.
        answer.catch(() => undefined);
        await untilWaiting();
        await client.query('commit');
        committed = true;
        return await answer;
      } finally {
        // Ended unless committed: an open transaction given back would hold its locks on later tests.
        client.release(!committed);
      }
    };
    const untilWaiting = async (): Promise<void> => {
      for (let tries = 0; tries < 200; tries += 1) {
        const { rows } = await pg.pool.query(
          `select 1 from pg_stat_activity
           where datname = current_database() and wait_event_type = 'Lock'`,
        );
        if (rows.length > 0) {
          return;
        }
        await sleep(10);
      }
      throw new Error('the second writer never waited');
    };
    const GIVE = `insert into learning_path_assignments (organisation_id, path_id, kind)
      values ($1, $2, 'organisation')`;
    const PUT_IN = `insert into learning_path_courses (organisation_id, path_id, course_id, position)
      values ($1, $2, $3, 0)`;

    it('keeps a path that is being given when it is deleted, and gives none that is deleted first', async () => {
      const [given, deleted] = [await newPath([]), await newPath([])];

      const kept = await inOrder(GIVE, [org, given], () => deletePath(db, actor(), given));
      const refused = await inOrder('delete from learning_paths where id = $1', [deleted], () =>
        assign(deleted, EVERYONE),
      );

      expect(kept).toBe('in_use');
      expect(refused).toEqual({ status: 'path_not_found' });
    });

    it('keeps a course that is being put in a path people are on, and puts in none deleted first', async () => {
      const person = await newPerson();
      const [path, coming, deleted] = [await newPath([]), await newCourse(), await newCourse()];
      await assign(path, EVERYONE);

      const kept = await inOrder(PUT_IN, [org, path, coming], () =>
        deleteCourse(db, actor(), coming),
      );
      const refused = await inOrder('delete from courses where id = $1', [deleted], () =>
        setCourses(path, [coming, deleted]),
      );

      expect(kept).toBe('has_enrolments');
      expect(refused).toEqual({ status: 'course_not_found' });
      expect(await onCourse(coming)).toEqual([person]);
      await expectSettled();
    });

    it('keeps a course given by hand while the path that gave it is being taken away', async () => {
      const [userId, courseId] = [await newPerson(), await newCourse()];
      const path = await newPath([courseId]);
      await assign(path, { kind: 'person', userId });

      await inOrder('delete from learning_path_assignments where path_id = $1', [path], () =>
        enrol(db, { organisationId: org, userId, courseId }),
      );

      expect(await onPath(path)).toEqual([]);
      expect(await onCourse(courseId)).toEqual([userId]);
      await expectSettled();
    });
  },
);
