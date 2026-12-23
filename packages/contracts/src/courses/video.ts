import { z } from 'zod';
import { VideoType } from './content.js';

/** Parts are this size, the last one the remainder. 8 MiB passes Node's 300 s request limit at 220 kbit/s. */
export const VIDEO_PART_BYTES = 8 * 1024 * 1024;
/** S3 allows 10,000 parts in one upload. */
export const MAX_VIDEO_PARTS = 10_000;
export const MAX_VIDEO_FILE_NAME = 255;

const Timestamp = z.iso.datetime();

const plainNameCharacter = (character: string): boolean => {
  const code = character.charCodeAt(0);
  return code >= 0x20 && code !== 0x7f && character !== '/' && character !== '\\';
};

// The name is shown back to the author only; slashes and control characters have no use in it.
const FileName = z
  .string()
  .trim()
  .min(1)
  .max(MAX_VIDEO_FILE_NAME)
  .refine((name) => [...name].every(plainNameCharacter), 'Give the file name without a path');

/** The size is checked against the install's limit; the type is learned from the bytes. */
export const CreateVideoUploadBody = z.strictObject({
  fileName: FileName,
  byteSize: z
    .int()
    .min(1)
    .max(VIDEO_PART_BYTES * MAX_VIDEO_PARTS),
});
export type CreateVideoUploadBody = z.infer<typeof CreateVideoUploadBody>;

export const VideoUploadParams = z.object({ uploadId: z.guid().toLowerCase() });
export type VideoUploadParams = z.infer<typeof VideoUploadParams>;

export const VideoPartParams = VideoUploadParams.extend({
  partNumber: z.coerce.number().int().min(1).max(MAX_VIDEO_PARTS),
});
export type VideoPartParams = z.infer<typeof VideoPartParams>;

/**
 * An upload in progress. Send each part from 1 to `partCount` as the raw body of a PUT, each
 * `partSize` bytes and the last the remainder, in any order; `receivedParts` says what is there.
 */
export const VideoUpload = z.object({
  uploadId: z.guid(),
  courseId: z.guid(),
  fileName: z.string(),
  byteSize: z.int(),
  partSize: z.int(),
  partCount: z.int(),
  receivedParts: z.array(z.int()),
  state: z.enum(['uploading', 'completing']),
  /** Moves 24 hours on with every part; after it the upload and its parts are removed. */
  expiresAt: Timestamp,
});
export type VideoUpload = z.infer<typeof VideoUpload>;

/** Every upload still open for a course, so one whose id was lost can be resumed or cancelled. */
export const VideoUploadList = z.object({ items: z.array(VideoUpload) });
export type VideoUploadList = z.infer<typeof VideoUploadList>;

export const VideoPartReceived = z.object({ partNumber: z.int(), byteSize: z.int() });
export type VideoPartReceived = z.infer<typeof VideoPartReceived>;

export const CancelledVideoUpload = z.object({ uploadId: z.guid() });
export type CancelledVideoUpload = z.infer<typeof CancelledVideoUpload>;

/**
 * Where the player loads the file. `url` is a path on the API; send range requests to it.
 * It stops working at `expiresAt`, and sooner when the learner may no longer watch: ask again.
 */
export const Playback = z.object({
  url: z.string(),
  expiresAt: Timestamp,
  /** Counted from this answer, for a player whose own clock may be wrong. */
  expiresInSeconds: z.int().nonnegative(),
  contentType: VideoType,
  /** Another id than before means that the file was replaced: play the new one from its start. */
  videoId: z.guid(),
});
export type Playback = z.infer<typeof Playback>;

export const PlaybackBody = z.strictObject({ launchId: z.guid() });
export type PlaybackBody = z.infer<typeof PlaybackBody>;
