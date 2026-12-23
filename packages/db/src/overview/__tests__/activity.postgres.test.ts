import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openOwnDatabase, type OwnDatabase } from '../../__tests__/own-database.js';
import { launchCourse } from '../../courses/launch.js';
import * as schema from '../../schema.js';

const { courses, enrolments, learnerActivity, organisations, users } = schema;

// The in-process database has one connection. These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;
const unique = (): string => crypto.randomUUID();

it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('noting activity, on real Postgres', { timeout: 60_000 }, () => {
  let own: OwnDatabase;
  let holder: pg.Pool;
  let learner: pg.Pool;
  let db: NodePgDatabase<typeof schema>;

  beforeAll(async () => {
    own = await openOwnDatabase(url ?? '', 'overview_activity');
    holder = new pg.Pool({ connectionString: own.url, max: 2 });
    // A report that had to wait for the row would fail here instead of hanging.
    learner = new pg.Pool({ connectionString: own.url, max: 2, options: '-c lock_timeout=2000' });
    db = drizzle(learner, { schema });
  });

  afterAll(async () => {
    await Promise.all([holder.end(), learner.end()]);
    await own.drop();
  });

  async function enrolledLearner() {
    const [org] = await db.insert(organisations).values({ name: unique() }).returning();
    const [person] = await db
      .insert(users)
      .values({
        organisationId: org.id,
        email: `${unique()}@example.test`,
        status: 'active',
        externalId: unique(),
      })
      .returning();
    const [course] = await db
      .insert(courses)
      .values({
        organisationId: org.id,
        title: 'Locks',
        published: true,
        kind: 'link',
        contentUrl: 'https://example.test/page',
        completionRule: 'on_confirm',
      })
      .returning();
    await db
      .insert(enrolments)
      .values({ organisationId: org.id, userId: person.id, courseId: course.id });
    return { organisationId: org.id, userId: person.id, courseId: course.id };
  }

  it('takes no lock on the activity row while it is fresh, so reports never queue on it', async () => {
    const request = await enrolledLearner();
    expect((await launchCourse(db, request)).status).toBe('launched');
    const client = await holder.connect();
    try {
      await client.query('begin');
      await client.query('select 1 from learner_activity where user_id = $1 for update', [
        request.userId,
      ]);
      // Opened again while another session holds the row: nothing waits.
      expect((await launchCourse(db, request)).status).toBe('launched');
    } finally {
      await client.query('rollback');
      client.release();
    }
  });

  // Both insert the row at once: the second must neither fail on the key nor wait to time out.
  it('lets two first activities of one person at once both succeed', async () => {
    const request = await enrolledLearner();
    const results = await Promise.all([launchCourse(db, request), launchCourse(db, request)]);
    expect(results.map((result) => result.status)).toEqual(['launched', 'launched']);
    const rows = await db
      .select()
      .from(learnerActivity)
      .where(eq(learnerActivity.userId, request.userId));
    expect(rows.map((row) => row.organisationId)).toEqual([request.organisationId]);
  });
});
