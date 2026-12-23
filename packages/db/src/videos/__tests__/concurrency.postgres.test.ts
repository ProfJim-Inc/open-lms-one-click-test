import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MIGRATIONS_FOLDER } from '../../__tests__/test-db.js';
import { type AuditActor } from '../../audit.js';
import { deleteCourse } from '../../courses/delete.js';
import * as schema from '../../schema.js';
import { attachVideo } from '../attach.js';
import { claimVideoGarbage } from '../sweep.js';
import { claimCompletion, startVideoUpload } from '../uploads.js';

const { courses, organisations, users, videos } = schema;

// The in-process database has one connection. These need TEST_POSTGRES_URL, as CI sets it.
const url = process.env.TEST_POSTGRES_URL;
const AT_ONCE = 20;
const LIMITS = {
  maxBytes: 1000,
  partSize: 8 * 1024 * 1024,
  openPerCourse: 3,
  openPerOrganisation: 1000,
};
const PROBED = { contentType: 'video/mp4', codecs: 'avc1.64001f', durationSeconds: 60 } as const;

describe.skipIf(!url)('videos at the same moment, on real Postgres', { timeout: 120_000 }, () => {
  const name = `videos_${crypto.randomUUID().replaceAll('-', '')}`;
  let admin: pg.Client;
  let pool: pg.Pool;
  let db: NodePgDatabase<typeof schema>;
  let actor: AuditActor;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`create database ${name}`);
    const own = new URL(url as string);
    own.pathname = `/${name}`;
    pool = new pg.Pool({ connectionString: own.toString(), max: 2 * AT_ONCE });
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const [org] = await db.insert(organisations).values({ name: 'videos' }).returning();
    const [person] = await db
      .insert(users)
      .values({ organisationId: org.id, email: 'author@example.test', status: 'active' })
      .returning();
    actor = { id: person.id, organisationId: org.id, requestId: 'req-c' };
  });

  afterAll(async () => {
    await pool.end();
    // Closed connections take a moment to leave; forcing them out throws where nobody listens.
    const drop = () => admin.query(`drop database if exists ${name}`);
    await vi.waitFor(drop, { timeout: 10_000, interval: 100 });
    await admin.end();
  });

  const start = (courseId: string) =>
    startVideoUpload(db, actor, { courseId, fileName: 'a.mp4', byteSize: 10 }, LIMITS);

  async function emptyCourse(): Promise<string> {
    const { organisationId } = actor;
    const [course] = await db.insert(courses).values({ organisationId, title: 'C' }).returning();
    return course.id;
  }

  async function completing() {
    const courseId = await emptyCourse();
    const started = await start(courseId);
    if (started.status !== 'started') {
      throw new Error(started.status);
    }
    await claimCompletion(db, actor.organisationId, started.video.id);
    return { courseId, videoId: started.video.id };
  }

  it('starts no more uploads for a course than it may have open', async () => {
    const courseId = await emptyCourse();
    const results = await Promise.all(Array.from({ length: AT_ONCE }, () => start(courseId)));
    expect(results.filter(({ status }) => status === 'started')).toHaveLength(3);
  });

  it('attaches a file or deletes its course, and neither waits for the other forever', async () => {
    const all = await Promise.all(Array.from({ length: AT_ONCE }, completing));
    const outcomes = await Promise.all(
      all.flatMap(({ courseId, videoId }) => [
        attachVideo(db, actor, videoId, PROBED).then(({ status }) => status),
        deleteCourse(db, actor, courseId),
      ]),
    );
    expect(new Set(outcomes).difference(new Set(['attached', 'not_found', 'deleted']))).toEqual(
      new Set(),
    );
  });

  it('never sweeps a file that becomes a course’s while the sweep looks', async () => {
    const all = await Promise.all(Array.from({ length: AT_ONCE }, completing));
    await db
      .update(videos)
      .set({ expiresAt: new Date(0) })
      .where(eq(videos.state, 'completing'));
    const attaching = all.map(({ videoId }) => attachVideo(db, actor, videoId, PROBED));
    await Promise.all([...attaching, claimVideoGarbage(db, 1000), claimVideoGarbage(db, 1000)]);
    const played = await db
      .select({ state: videos.state })
      .from(courses)
      .innerJoin(videos, eq(videos.id, courses.videoId));
    expect(played.filter(({ state }) => state !== 'ready')).toEqual([]);
  });
});
