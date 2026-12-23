import { type Playback } from '@open-lms/contracts';
import {
  grantPlayback,
  type Database,
  type PlaybackRefusal,
  type PlaybackRequest,
} from '@open-lms/db';
import { ApiError } from '../errors.js';

export const MEDIA_PATH = '/media/videos';

const REFUSED: Record<PlaybackRefusal, () => ApiError> = {
  not_found: () => new ApiError('not_found', 'There is nothing of yours at this address'),
  not_enrolled: () => new ApiError('not_enrolled', 'You are not enrolled in this course'),
  not_published: () =>
    new ApiError('course_not_published', 'This course is not available right now'),
  deactivated: () => new ApiError('deactivated', 'This account is deactivated'),
  superseded: () =>
    new ApiError('launch_superseded', 'This course was opened again, so this player stops here'),
  no_file: () => new ApiError('conflict', 'This course does not play an uploaded file'),
};

/** A fresh address for the learner's player. */
export async function playbackFor(db: Database, request: PlaybackRequest): Promise<Playback> {
  const granted = await grantPlayback(db, request);
  if (granted.status !== 'granted') {
    throw REFUSED[granted.status]();
  }
  return {
    url: `${MEDIA_PATH}/${granted.token}`,
    expiresAt: granted.expiresAt.toISOString(),
    expiresInSeconds: granted.expiresInSeconds,
    videoId: granted.videoId,
    contentType: granted.contentType as Playback['contentType'],
  };
}
