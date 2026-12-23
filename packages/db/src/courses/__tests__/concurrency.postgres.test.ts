import { eq, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { unnamed } from '../../__tests__/course-seeds.js';
import {
  commitCounting,
  launchScorm,
  newPackage,
  startedAgo,
} from '../../__tests__/scorm-seeds.js';
import { MIGRATIONS_FOLDER } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { updateCourse } from '../authoring.js';
import { enrol, removeEnrolment } from '../enrolments.js';
import { launchCourse } from '../launch.js';
import { reportProgress } from '../progress.js';
import { addScormPackage } from '../scorm/index.js';

const { attempts, courses, enrolments, organisations, scormAttempts, users } = schema;

// The in-process database has one connection. These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;
const AT_ONCE = 20;
const LINK_URL = 'https://example.test/page';

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('at the same moment, on real Postgres', { timeout: 120_000 }, () => {
  // A database of its own, so no other test file migrates the same one at the same time.
  const name = `courses_${crypto.randomUUID().replaceAll('-', '')}`;
  let admin: pg.Client;
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;
  let organisationId: string;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`create database ${name}`);
    const own = new URL(url as string);
    own.pathname = `/${name}`;
    pool = new pg.Pool({ connectionString: own.toString(), max: 2 * AT_ONCE });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const [org] = await db.insert(organisations).values({ name: 'concurrency' }).returning();
    organisationId = org.id;
  });

  afterAll(async () => {
    await pool.end();
    // Closed connections take a moment to leave; forcing them out throws where nobody listens.
    const drop = () => admin.query(`drop database if exists ${name}`);
    await vi.waitFor(drop, { timeout: 10_000, interval: 100 });
    await admin.end();
  });

  async function enrolledInLink() {
    const [person] = await db
      .insert(users)
      .values({ organisationId, email: `${crypto.randomUUID()}@example.test`, status: 'active' })
      .returning();
    const [course] = await db
      .insert(courses)
      .values({
        organisationId,
        title: 'Link',
        published: true,
        kind: 'link',
        contentUrl: LINK_URL,
        completionRule: 'on_confirm',
      })
      .returning();
    await db.insert(enrolments).values({ organisationId, userId: person.id, courseId: course.id });
    return { organisationId, userId: person.id, courseId: course.id };
  }

  async function enrolled() {
    const [person] = await db
      .insert(users)
      .values({ organisationId, email: `${crypto.randomUUID()}@example.test`, status: 'active' })
      .returning();
    const [course] = await db
      .insert(courses)
      .values({
        organisationId,
        title: 'Video',
        published: true,
        kind: 'video',
        contentUrl: 'https://example.test/v.mp4',
        completionRule: 'watched_share',
        completionPercent: 90,
        durationSeconds: 6000,
      })
      .returning();
    const [enrolment] = await db
      .insert(enrolments)
      .values({ organisationId, userId: person.id, courseId: course.id })
      .returning();
    return { organisationId, userId: person.id, courseId: course.id, enrolmentId: enrolment.id };
  }

  const attemptsOf = (enrolmentId: string) =>
    db.select().from(attempts).where(eq(attempts.enrolmentId, enrolmentId));

  it('many launches make one attempt and all answer it', async () => {
    const who = await enrolled();

    const results = await Promise.all(Array.from({ length: AT_ONCE }, () => launchCourse(db, who)));

    const ids = results.map((r) => (r.status === 'launched' ? r.attempt.id : r.status));
    expect(new Set(ids).size).toBe(1);
    expect(await attemptsOf(who.enrolmentId)).toHaveLength(1);
  });

  it('many reports share the time that passed instead of each being credited it', async () => {
    const who = await enrolled();
    const launch = await launchCourse(db, who);
    const attemptId = launch.status === 'launched' ? launch.attempt.id : '';
    const launchId = launch.status === 'launched' ? launch.launchId : '';
    await db
      .update(attempts)
      .set({ lastActivityAt: sql`now() - interval '60 seconds'` })
      .where(eq(attempts.id, attemptId));

    await Promise.all(
      Array.from({ length: AT_ONCE }, () =>
        reportProgress(db, {
          ...who,
          attemptId,
          launchId,
          watchedSeconds: 5000,
          positionSeconds: 10,
        }),
      ),
    );

    const [attempt] = await attemptsOf(who.enrolmentId);
    expect(attempt.timeSpentSeconds).toBeGreaterThanOrEqual(60);
    expect(attempt.timeSpentSeconds).toBeLessThan(70);
  });

  it('a launch and a change of rule at once never pair an open attempt with an on-open course', async () => {
    const people = await Promise.all(Array.from({ length: AT_ONCE }, () => enrolledInLink()));
    const onOpen = { kind: 'link', contentUrl: LINK_URL, completionRule: 'on_open' } as const;

    const results = await Promise.all(
      people.flatMap((who) => [
        launchCourse(db, who),
        updateCourse(db, unnamed(organisationId), who.courseId, { content: onOpen }),
      ]),
    );

    const launches = results.filter((r) => 'attempt' in r && 'course' in r);
    expect(launches).toHaveLength(AT_ONCE);
    for (const launch of launches) {
      const opened = launch.course.completionRule === 'on_open';
      expect(launch.attempt.completedAt !== null).toBe(opened);
    }
  });

  it('an enrol racing a removal or a deleted person always answers a whole enrolment', async () => {
    const people = await Promise.all(Array.from({ length: AT_ONCE }, () => enrolledInLink()));
    await Promise.all(people.map((who) => removeEnrolment(db, who)));

    const results = await Promise.all(
      people.map((who, i) =>
        Promise.all([
          enrol(db, who),
          i % 2 === 0 ? removeEnrolment(db, who) : db.delete(users).where(eq(users.id, who.userId)),
        ]).then(([enrolled]) => ({ who, enrolled })),
      ),
    );

    for (const { who, enrolled } of results) {
      if (enrolled.status === 'enrolled') {
        expect(enrolled.enrolment).toMatchObject({ userId: who.userId, removedAt: null });
      } else {
        expect(enrolled.status).toBe('person_not_found');
      }
    }
  });

  const upload = (courseId: string) =>
    addScormPackage(db, { organisationId, id: null, requestId: null }, newPackage(courseId));

  async function enrolledInScorm() {
    const [person] = await db
      .insert(users)
      .values({ organisationId, email: `${crypto.randomUUID()}@example.test`, status: 'active' })
      .returning();
    const [course] = await db.insert(courses).values({ organisationId, title: 'S' }).returning();
    await upload(course.id);
    await db.update(courses).set({ published: true }).where(eq(courses.id, course.id));
    const [enrolment] = await db
      .insert(enrolments)
      .values({ organisationId, userId: person.id, courseId: course.id })
      .returning();
    return { organisationId, userId: person.id, courseId: course.id, id: enrolment.id };
  }

  const runOf = async (attemptId: string) =>
    (await db.select().from(scormAttempts).where(eq(scormAttempts.attemptId, attemptId)))[0];

  it('two uploads of one course never share a version', async () => {
    const { courseId } = await enrolledInScorm();
    const results = await Promise.all(Array.from({ length: AT_ONCE }, () => upload(courseId)));
    const versions = results.map((r) => (r.status === 'added' ? r.package.version : r.status));
    expect(new Set(versions).size).toBe(AT_ONCE);
  });

  it('one commit sent many times is applied once, and time is counted once', async () => {
    const { tokenHash, attemptId } = await launchScorm(db, await enrolledInScorm());
    await startedAgo(db, attemptId, 1000);
    const send = () => commitCounting(db, tokenHash, { count: 3 }, { totalTimeSeconds: 60 });
    await Promise.all(Array.from({ length: AT_ONCE }, send));
    expect(await runOf(attemptId)).toMatchObject({ applied: 3, live: { calls: 3 } });
    const [attempt] = await db.select().from(attempts).where(eq(attempts.id, attemptId));
    expect(attempt.timeSpentSeconds).toBe(60);
  });

  it('a commit racing a new launch is either carried into it or refused, never half', async () => {
    const people = await Promise.all(Array.from({ length: AT_ONCE }, () => enrolledInScorm()));
    for (const who of people) {
      const old = await launchScorm(db, who);
      const [commit] = await Promise.all([commitCounting(db, old.tokenHash), launchScorm(db, who)]);
      const { base, live, applied } = await runOf(old.attemptId);
      expect({ live, applied }).toEqual({ live: null, applied: 0 });
      expect(base).toEqual(commit.status === 'stored' ? { calls: 1 } : null);
    }
  });
});
