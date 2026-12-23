import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, inArray, or, sql } from 'drizzle-orm';
import { type VideoRefusal } from '../audit-videos.js';
import { recordAudit, type AuditActor, type Transaction } from '../audit.js';
import { isCourseStarted } from '../courses/started.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { changesKind } from './started.js';

const { courses, videos } = schema;

export type VideoRow = typeof videos.$inferSelect;

export interface UploadLimits {
  maxBytes: number;
  partSize: number;
  openPerCourse: number;
  openPerOrganisation: number;
}

export interface NewUpload {
  courseId: string;
  fileName: string;
  byteSize: number;
}

/**
 * `kind_in_use`: a course of another kind that people have started cannot turn into a video.
 * `has_modules`: a course made of modules plays nothing itself.
 */
export type StartRefusal =
  'not_found' | 'kind_in_use' | 'has_modules' | 'too_large' | 'too_many_uploads';
export type StartResult = { status: 'started'; video: VideoRow } | { status: StartRefusal };

const OPEN = ['uploading', 'completing'] as const;
/** How long an upload waits for its next part before the sweep takes it away. */
export const UPLOAD_IDLE = sql`interval '24 hours'`;
/** How long completing may take. After it, the API that was at it is taken to have stopped. */
const COMPLETING_LEASE = sql`interval '10 minutes'`;
// Completing starts the 24 hours again, so what is left of them says when it was claimed.
const COMPLETING_LAPSED = and(
  eq(videos.state, 'completing'),
  sql`${videos.expiresAt} < now() + ${UPLOAD_IDLE} - ${COMPLETING_LEASE}`,
);
/** Nobody is at work on it: it waits for parts, or whoever was completing it stopped. */
const AT_REST = or(eq(videos.state, 'uploading'), COMPLETING_LAPSED);

const openIn = (organisationId: string) =>
  and(eq(videos.organisationId, organisationId), inArray(videos.state, OPEN));

/** One upload that is still waited for. */
const awaited = (organisationId: string, id: string) =>
  and(
    eq(videos.id, id),
    eq(videos.organisationId, organisationId),
    sql`${videos.expiresAt} > now()`,
  );

async function openCount(db: Database | Transaction, organisationId: string, courseId?: string) {
  const [row] = await db
    .select({ n: count() })
    .from(videos)
    .where(and(openIn(organisationId), courseId ? eq(videos.courseId, courseId) : undefined));
  return row.n;
}

async function refusalToStart(
  tx: Transaction,
  actor: AuditActor,
  upload: NewUpload,
  limits: UploadLimits,
): Promise<StartRefusal | undefined> {
  // Held to the end, so two starts for one course are counted one after the other.
  const [course] = await tx
    .select({ kind: courses.kind, hasModules: courses.hasModules })
    .from(courses)
    .where(and(eq(courses.id, upload.courseId), eq(courses.organisationId, actor.organisationId)))
    .for('update');
  if (!course) {
    return 'not_found';
  }
  if (course.hasModules) {
    return 'has_modules';
  }
  if (changesKind(course.kind) && (await isCourseStarted(tx, upload.courseId))) {
    return 'kind_in_use';
  }
  if (upload.byteSize > limits.maxBytes) {
    return 'too_large';
  }
  const full =
    (await openCount(tx, actor.organisationId, upload.courseId)) >= limits.openPerCourse ||
    (await openCount(tx, actor.organisationId)) >= limits.openPerOrganisation;
  return full ? 'too_many_uploads' : undefined;
}

/** Writes the row before storage hears of the upload, so every stored file has had a row. */
export function startVideoUpload(
  db: Database,
  actor: AuditActor,
  upload: NewUpload,
  limits: UploadLimits,
): Promise<StartResult> {
  return db.transaction(async (tx) => {
    const refusal = await refusalToStart(tx, actor, upload, limits);
    if (refusal) {
      return { status: refusal };
    }
    const id = randomUUID();
    const [video] = await tx
      .insert(videos)
      .values({
        id,
        organisationId: actor.organisationId,
        courseId: upload.courseId,
        uploadedBy: actor.type === 'scim_token' ? null : actor.id,
        storageKey: `videos/${actor.organisationId}/${id}`,
        fileName: upload.fileName,
        byteSize: upload.byteSize,
        partSize: limits.partSize,
        expiresAt: sql`now() + ${UPLOAD_IDLE}`,
      })
      .returning();
    await recordAudit(tx, actor, { action: 'video_upload.started', targetId: id, details: {} });
    return { status: 'started', video };
  });
}

export async function setStorageUploadId(db: Database, id: string, storageUploadId: string) {
  await db.update(videos).set({ storageUploadId }).where(eq(videos.id, id));
}

/** An upload still open in the organisation, whatever course it is for. */
export async function findVideoUpload(
  db: Database,
  organisationId: string,
  id: string,
): Promise<VideoRow | undefined> {
  const [video] = await db
    .select()
    .from(videos)
    .where(and(eq(videos.id, id), openIn(organisationId), sql`${videos.expiresAt} > now()`));
  return video;
}

/** The uploads still open for a course, oldest first. */
export function listVideoUploads(
  db: Database,
  organisationId: string,
  courseId: string,
): Promise<VideoRow[]> {
  return db
    .select()
    .from(videos)
    .where(
      and(openIn(organisationId), eq(videos.courseId, courseId), sql`${videos.expiresAt} > now()`),
    )
    .orderBy(asc(videos.createdAt), asc(videos.id));
}

/** Before a part is read: the upload is open, and its wait for the next part starts again. */
export async function leasePart(
  db: Database,
  organisationId: string,
  id: string,
): Promise<VideoRow | undefined> {
  const [video] = await db
    .update(videos)
    .set({ expiresAt: sql`now() + ${UPLOAD_IDLE}` })
    .where(and(awaited(organisationId, id), eq(videos.state, 'uploading')))
    .returning();
  return video;
}

/**
 * Only one caller completes an upload at a time; a part cannot start once this has. One whose
 * API stopped half way can be claimed again, so a restart never costs the author the upload.
 */
export async function claimCompletion(
  db: Database,
  organisationId: string,
  id: string,
): Promise<VideoRow | undefined> {
  const [video] = await db
    .update(videos)
    .set({ state: 'completing', expiresAt: sql`now() + ${UPLOAD_IDLE}` })
    .where(and(awaited(organisationId, id), AT_REST))
    .returning();
  return video;
}

/** After completing failed for a reason that may pass: the caller can try again. */
export async function reopenUpload(db: Database, id: string): Promise<void> {
  await db
    .update(videos)
    .set({ state: 'uploading', expiresAt: sql`now() + ${UPLOAD_IDLE}` })
    .where(and(eq(videos.id, id), eq(videos.state, 'completing')));
}

/**
 * Hands an open upload to the sweep, which removes what storage holds of it, and records why.
 * It cannot be cancelled while its parts are being joined: the file could appear after the sweep.
 */
export function endVideoUpload(
  db: Database,
  actor: AuditActor,
  id: string,
  why: { cancelled: true } | { refused: VideoRefusal },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const ended = await tx
      .update(videos)
      .set({ state: 'deleting' })
      .where(
        and(
          eq(videos.id, id),
          eq(videos.organisationId, actor.organisationId),
          'refused' in why ? eq(videos.state, 'completing') : AT_REST,
        ),
      )
      .returning({ id: videos.id });
    if (ended.length === 0) {
      return false;
    }
    await recordAudit(
      tx,
      actor,
      'refused' in why
        ? { action: 'video_upload.refused', targetId: id, details: { reason: why.refused } }
        : { action: 'video_upload.cancelled', targetId: id, details: {} },
    );
    return true;
  });
}
