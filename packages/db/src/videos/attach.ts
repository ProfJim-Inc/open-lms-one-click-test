import { and, eq, inArray, sql } from 'drizzle-orm';
import { recordAudit, type AuditActor, type Transaction } from '../audit.js';
import { type CourseRow } from '../courses/authoring.js';
import { isCourseStarted } from '../courses/started.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { changesKind } from './started.js';
import { type VideoRow } from './uploads.js';

const { courses, videos } = schema;

const DEFAULT_PERCENT = 90;

/** What reading the stored file back found. */
export interface ProbedVideo {
  contentType: 'video/mp4' | 'video/webm';
  codecs: string;
  durationSeconds: number;
}

/** `has_modules`: it was divided into modules while the file came in. */
export type AttachRefusal = 'not_found' | 'kind_in_use' | 'has_modules' | 'not_completing';
export type AttachResult =
  | { status: 'attached'; course: CourseRow; video: VideoRow; replacedVideoId: string | null }
  | { status: AttachRefusal };

async function lockedFor(tx: Transaction, organisationId: string, videoId: string) {
  // The course first, as deleting a course does: the other way round the two could deadlock.
  // A launch takes a share of this row, so no launch sees half a swap.
  const [course] = await tx
    .select()
    .from(courses)
    .where(
      and(
        eq(courses.organisationId, organisationId),
        inArray(
          courses.id,
          tx.select({ id: videos.courseId }).from(videos).where(eq(videos.id, videoId)),
        ),
      ),
    )
    .for('update');
  const [video] = await tx
    .select()
    .from(videos)
    .where(
      and(
        eq(videos.id, videoId),
        eq(videos.organisationId, organisationId),
        eq(videos.state, 'completing'),
      ),
    )
    .for('update');
  return { video, course };
}

async function swapIn(tx: Transaction, course: CourseRow, videoId: string, probed: ProbedVideo) {
  const [video] = await tx
    .update(videos)
    .set({ ...probed, state: 'ready', readyAt: sql`now()` })
    .where(eq(videos.id, videoId))
    .returning();
  const [swapped] = await tx
    .update(courses)
    .set({
      kind: 'video',
      videoId,
      contentUrl: null,
      launchTargetId: null,
      ltiToolId: null,
      durationSeconds: probed.durationSeconds,
      completionRule: 'watched_share',
      // As one item it is another now, so a save of its modules from before is refused.
      modulesRevision: course.modulesRevision + 1,
      completionPercent: course.kind === 'video' ? course.completionPercent : DEFAULT_PERCENT,
      updatedAt: sql`now()`,
    })
    .where(eq(courses.id, course.id))
    .returning();
  return { video, course: swapped };
}

/**
 * Makes a completed upload the course's video, in place of an address or an earlier file.
 * Attempts are left as they are: completion stays, credited time stays, progress only grows.
 */
export function attachVideo(
  db: Database,
  actor: AuditActor,
  videoId: string,
  probed: ProbedVideo,
): Promise<AttachResult> {
  return db.transaction(async (tx) => {
    const { video, course } = await lockedFor(tx, actor.organisationId, videoId);
    if (!video) {
      return { status: 'not_completing' };
    }
    if (!course) {
      return { status: 'not_found' };
    }
    if (course.hasModules) {
      return { status: 'has_modules' };
    }
    if (changesKind(course.kind) && (await isCourseStarted(tx, course.id))) {
      return { status: 'kind_in_use' };
    }
    const swapped = await swapIn(tx, course, videoId, probed);
    const replacedVideoId = course.videoId;
    await recordAudit(tx, actor, {
      action: 'course.video_attached',
      targetId: course.id,
      details: {
        videoId: video.id,
        contentType: probed.contentType,
        ...(replacedVideoId !== null && { replacedVideoId }),
      },
    });
    return { status: 'attached', ...swapped, replacedVideoId };
  });
}

/** The files of these courses, by id, for answers that describe a course. */
export async function videoFiles(
  db: Database,
  organisationId: string,
  ids: readonly string[],
): Promise<Map<string, VideoRow>> {
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await db
    .select()
    .from(videos)
    .where(and(eq(videos.organisationId, organisationId), inArray(videos.id, [...ids])));
  return new Map(rows.map((row) => [row.id, row]));
}

/** The course that plays this file now, to answer a completion that is asked for again. */
export async function findAttachedCourse(
  db: Database,
  organisationId: string,
  videoId: string,
): Promise<CourseRow | undefined> {
  const [course] = await db
    .select()
    .from(courses)
    .where(and(eq(courses.videoId, videoId), eq(courses.organisationId, organisationId)));
  return course;
}
