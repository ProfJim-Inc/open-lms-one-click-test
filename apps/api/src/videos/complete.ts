import { type Course } from '@open-lms/contracts';
import {
  attachVideo,
  claimCompletion,
  endVideoUpload,
  findAttachedCourse,
  findVideoUpload,
  partBytes,
  partCountOf,
  reopenUpload,
  type AttachRefusal,
  type CourseRow,
  type ProbedVideo,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { describeCourse } from '../routes/course-answers.js';
import { type MediaStore } from '../storage/media-store.js';
import { probeVideo, Refused, type ByteSource } from './probe/index.js';
import { fromStorage } from './storage-errors.js';
import { noSuchUpload, openVideo, type OpenVideo, type UploadContext } from './upload.js';

const NOT_ATTACHED: Record<AttachRefusal, () => ApiError> = {
  not_found: () => new ApiError('not_found', 'The course of this upload is no longer there'),
  kind_in_use: () =>
    new ApiError('conflict', 'People have started this course, so its kind cannot change'),
  has_modules: () =>
    new ApiError('conflict', 'This course is made of modules, so its content is changed there'),
  not_completing: noSuchUpload,
};

/** Reads ranges of a stored object into memory; the probe bounds how much. */
function storedFile(store: MediaStore, key: string, size: number): ByteSource {
  return {
    size,
    async read(start, length) {
      if (length === 0) {
        return Buffer.alloc(0);
      }
      return fromStorage(async () => {
        const found = await store.get(key, { start, end: start + length - 1 });
        const chunks: Buffer[] = [];
        for await (const chunk of found?.body ?? []) {
          chunks.push(chunk as Buffer);
        }
        return Buffer.concat(chunks);
      });
    },
  };
}

/** Joins the parts, unless an earlier try got that far before it failed. */
async function joinParts(store: MediaStore, video: OpenVideo): Promise<void> {
  const { storageKey, storageUploadId } = video;
  const parts = await store.parts(storageKey, storageUploadId);
  if (parts === undefined) {
    return;
  }
  const sizes = new Map(parts.map((part) => [part.partNumber, part.byteSize]));
  const numbers = Array.from({ length: partCountOf(video) }, (_, index) => index + 1);
  const missing = numbers.filter((number) => sizes.get(number) !== partBytes(video, number));
  if (missing.length > 0) {
    const some = missing.slice(0, 20).join(', ');
    throw new ApiError('conflict', `${missing.length} parts are still missing, such as ${some}`);
  }
  const wanted = parts.filter((part) => part.partNumber <= numbers.length);
  await store.complete(storageKey, storageUploadId, wanted);
}

async function checkedFile(store: MediaStore, video: OpenVideo): Promise<ProbedVideo> {
  await fromStorage(() => joinParts(store, video));
  const size = await fromStorage(() => store.sizeOf(video.storageKey));
  if (size === undefined) {
    throw noSuchUpload();
  }
  if (size !== video.byteSize) {
    throw new Refused('unreadable', 'The stored file is not the size that was announced');
  }
  return probeVideo(storedFile(store, video.storageKey, size));
}

/** The answer to a second "complete", sent when the first one's answer was lost. */
async function alreadyDone({ db, actor }: UploadContext, uploadId: string): Promise<CourseRow> {
  const { organisationId } = actor;
  if (await findVideoUpload(db, organisationId, uploadId)) {
    throw new ApiError('conflict', 'This upload is already being completed');
  }
  const course = await findAttachedCourse(db, organisationId, uploadId);
  if (!course) {
    throw noSuchUpload();
  }
  return course;
}

/**
 * Checks the whole stored file and makes it the course's video. A file that is not a video we
 * play ends the upload; any other failure leaves it open, to be completed again.
 */
export async function completeUpload(context: UploadContext, uploadId: string): Promise<Course> {
  const { db, store, actor } = context;
  const claimed = await claimCompletion(db, actor.organisationId, uploadId);
  if (!claimed) {
    return describeCourse(db, await alreadyDone(context, uploadId));
  }
  try {
    const probed = await checkedFile(store, openVideo(claimed));
    const result = await attachVideo(db, actor, uploadId, probed);
    if (result.status !== 'attached') {
      throw NOT_ATTACHED[result.status]();
    }
    return await describeCourse(db, result.course);
  } catch (err) {
    if (err instanceof Refused) {
      await endVideoUpload(db, actor, uploadId, { refused: err.reason });
      throw new ApiError('video_unreadable', err.message);
    }
    await reopenUpload(db, uploadId);
    throw err;
  }
}
