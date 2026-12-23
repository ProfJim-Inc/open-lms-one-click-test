import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { seedEnrolment, type SeededEnrolment } from './course-seeds.js';
import { type TestDb } from './test-db.js';

const { courses, videos } = schema;

type NewVideo = typeof videos.$inferInsert;

export const MiB = 1024 * 1024;
export const PART = 8 * MiB;

/** A video row for the course, open for parts unless the overrides say otherwise. */
export async function seedVideo(
  db: TestDb,
  organisationId: string,
  courseId: string | null,
  overrides: Partial<NewVideo> = {},
) {
  const id = randomUUID();
  const [video] = await db
    .insert(videos)
    .values({
      id,
      organisationId,
      courseId,
      storageKey: `videos/${organisationId}/${id}`,
      fileName: 'lesson.mp4',
      byteSize: 20 * MiB,
      partSize: PART,
      expiresAt: sql`now() + interval '1 day'`,
      ...overrides,
    })
    .returning();
  return video;
}

export const READY = {
  state: 'ready',
  contentType: 'video/mp4',
  codecs: 'avc1.64001f,mp4a.40.2',
  durationSeconds: 600,
  readyAt: new Date(Date.now() - 60 * 60 * 1000),
} as const;

/** Makes a ready file the course's video. */
export async function seedCourseFile(db: TestDb, organisationId: string, courseId: string) {
  const video = await seedVideo(db, organisationId, courseId, READY);
  await db
    .update(courses)
    .set({
      kind: 'video',
      contentUrl: null,
      videoId: video.id,
      durationSeconds: 600,
      completionRule: 'watched_share',
      completionPercent: 90,
    })
    .where(eq(courses.id, courseId));
  return video;
}

/** An active learner enrolled in a published video course that plays an uploaded file. */
export async function seedFileEnrolment(
  db: TestDb,
  organisationId: string,
): Promise<SeededEnrolment & { videoId: string }> {
  const enrolment = await seedEnrolment(db, organisationId, {
    kind: 'video',
    contentUrl: 'https://example.test/v.mp4',
    completionRule: 'watched_share',
    completionPercent: 90,
    durationSeconds: 600,
    published: false,
  });
  const video = await seedCourseFile(db, organisationId, enrolment.courseId);
  await db.update(courses).set({ published: true }).where(eq(courses.id, enrolment.courseId));
  return { ...enrolment, videoId: video.id };
}

/** Puts a row's deadline in the past. */
export async function expire(db: TestDb, videoId: string) {
  await db
    .update(videos)
    .set({ expiresAt: sql`now() - interval '1 second'` })
    .where(eq(videos.id, videoId));
}
