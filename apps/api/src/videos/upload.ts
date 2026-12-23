import { type Readable } from 'node:stream';
import { type VideoUpload } from '@open-lms/contracts';
import {
  endVideoUpload,
  findCourse,
  findVideoUpload,
  leasePart,
  listVideoUploads,
  partBytes,
  partCountOf,
  setStorageUploadId,
  startVideoUpload,
  type AuditActor,
  type Database,
  type NewUpload,
  type StartRefusal,
  type UploadLimits,
  type VideoRow,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type RawBody } from '../http/raw-body.js';
import { type MediaStore } from '../storage/media-store.js';
import { notStored } from '../storage/storage-errors.js';
import { firstLook } from './first-look.js';
import { fromStorage, storageUnavailable } from './storage-errors.js';

export interface UploadContext {
  db: Database;
  store: MediaStore;
  actor: AuditActor;
}

export const noSuchUpload = (): ApiError =>
  new ApiError('not_found', 'There is no such upload, or it was given up. Start it again.');

const NOT_STARTED: Record<StartRefusal, () => ApiError> = {
  not_found: () => new ApiError('not_found', 'There is no such course'),
  kind_in_use: () =>
    new ApiError('conflict', 'People have started this course, so its kind cannot change'),
  has_modules: () =>
    new ApiError('conflict', 'This course is made of modules, so its content is changed there'),
  too_large: () => new ApiError('payload_too_large', 'The video is larger than this LMS takes'),
  too_many_uploads: () =>
    new ApiError('conflict', 'Too many uploads are open. Finish or cancel one first.'),
};

/** The upload with storage's id for it, which it has from the first answer on. */
export type OpenVideo = VideoRow & { storageUploadId: string };
export function openVideo(video: VideoRow | undefined): OpenVideo {
  if (!video?.storageUploadId) {
    throw noSuchUpload();
  }
  return video as OpenVideo;
}

const toUpload = (video: VideoRow, receivedParts: number[]): VideoUpload => ({
  uploadId: video.id,
  courseId: video.courseId as string,
  fileName: video.fileName,
  byteSize: video.byteSize,
  partSize: video.partSize,
  partCount: partCountOf(video),
  receivedParts,
  state: video.state === 'completing' ? 'completing' : 'uploading',
  expiresAt: video.expiresAt.toISOString(),
});

export async function startUpload(
  { db, store, actor }: UploadContext,
  upload: NewUpload,
  limits: UploadLimits,
): Promise<VideoUpload> {
  const started = await startVideoUpload(db, actor, upload, limits);
  if (started.status !== 'started') {
    throw NOT_STARTED[started.status]();
  }
  const { video } = started;
  try {
    await setStorageUploadId(db, video.id, await store.start(video.storageKey));
  } catch (err) {
    await endVideoUpload(db, actor, video.id, { cancelled: true });
    throw storageUnavailable(err);
  }
  return toUpload(video, []);
}

/** The parts storage holds whole: all of them once an earlier complete has joined them. */
async function receivedParts(store: MediaStore, video: OpenVideo): Promise<number[]> {
  const parts = await store.parts(video.storageKey, video.storageUploadId);
  if (parts) {
    const whole = parts.filter((part) => part.byteSize === partBytes(video, part.partNumber));
    return whole.map((part) => part.partNumber);
  }
  if ((await store.sizeOf(video.storageKey)) === undefined) {
    return [];
  }
  return Array.from({ length: partCountOf(video) }, (_, index) => index + 1);
}

/** The upload and the parts storage holds, for a sender that carries on after a break. */
export async function readUpload(context: UploadContext, uploadId: string): Promise<VideoUpload> {
  const { db, store, actor } = context;
  const video = openVideo(await findVideoUpload(db, actor.organisationId, uploadId));
  if (video.courseId === null) {
    throw noSuchUpload();
  }
  return toUpload(video, await fromStorage(() => receivedParts(store, video)));
}

export async function listUploads({ db, store, actor }: UploadContext, courseId: string) {
  if (!(await findCourse(db, actor.organisationId, courseId))) {
    throw NOT_STARTED.not_found();
  }
  const rows = await listVideoUploads(db, actor.organisationId, courseId);
  const open = rows.filter((row): row is OpenVideo => row.storageUploadId !== null);
  const items = await fromStorage(() =>
    Promise.all(open.map(async (video) => toUpload(video, await receivedParts(store, video)))),
  );
  return { items };
}

function checkedLength(video: VideoRow, partNumber: number, body: RawBody): number {
  if (partNumber > partCountOf(video)) {
    throw new ApiError('validation_failed', `This upload has ${partCountOf(video)} parts`);
  }
  const length = partBytes(video, partNumber);
  if (body.length !== length) {
    throw new ApiError(
      'validation_failed',
      `Send part ${partNumber} as exactly ${length} bytes, with a Content-Length`,
    );
  }
  return length;
}

/** Streams one part to storage. Sending a part again replaces it. */
export async function receivePart(
  { db, store, actor }: UploadContext,
  { uploadId, partNumber }: { uploadId: string; partNumber: number },
  raw: RawBody,
) {
  const video = openVideo(await leasePart(db, actor.organisationId, uploadId));
  const length = checkedLength(video, partNumber, raw);
  const body: Readable = partNumber === 1 ? raw.open(firstLook()) : raw.open();
  await fromStorage(
    () => store.putPart(video.storageKey, video.storageUploadId, partNumber, { body, length }),
    notStored,
  );
  return { partNumber, byteSize: length };
}

export async function cancelUpload({ db, actor }: UploadContext, uploadId: string) {
  if (!(await endVideoUpload(db, actor, uploadId, { cancelled: true }))) {
    throw (await findVideoUpload(db, actor.organisationId, uploadId))
      ? new ApiError('conflict', 'This upload is being completed, so it cannot be cancelled now')
      : noSuchUpload();
  }
  return { uploadId };
}
