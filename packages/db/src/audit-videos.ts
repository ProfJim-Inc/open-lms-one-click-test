import { id, oneOf } from './audit-roles.js';

export const VIDEO_REFUSALS = [
  'not_a_video',
  'codec',
  'duration',
  'too_long',
  'unreadable',
] as const;
export type VideoRefusal = (typeof VIDEO_REFUSALS)[number];
const VIDEO_TYPES = ['video/mp4', 'video/webm'] as const;

type VideoRefused = { reason: VideoRefusal };
type VideoDetached = { videoId: string };
type VideoAttached = {
  videoId: string;
  /** Left out when the course had no file before. */
  replacedVideoId?: string;
  contentType: (typeof VIDEO_TYPES)[number];
};

export interface VideoDetails {
  'video_upload.started': Record<string, never>;
  'video_upload.cancelled': Record<string, never>;
  'video_upload.refused': VideoRefused;
  'course.video_attached': VideoAttached;
  'course.video_detached': VideoDetached;
}

const refused = (given: VideoRefused): VideoRefused => ({
  reason: oneOf(VIDEO_REFUSALS, given.reason, 'a reason'),
});

const detached = (given: VideoDetached): VideoDetached => ({ videoId: id(given.videoId) });

const attached = (given: VideoAttached): VideoAttached => ({
  videoId: id(given.videoId),
  ...(given.replacedVideoId !== undefined && { replacedVideoId: id(given.replacedVideoId) }),
  contentType: oneOf(VIDEO_TYPES, given.contentType, 'a video type'),
});

/** What each record about a video keeps, rebuilt from the fields named above. */
export const VIDEO_DETAILS: {
  [A in keyof VideoDetails]: (given: VideoDetails[A]) => VideoDetails[A];
} = {
  'video_upload.started': () => ({}),
  'video_upload.cancelled': () => ({}),
  'video_upload.refused': refused,
  'course.video_attached': attached,
  'course.video_detached': detached,
};

/** What each record about a video is about. */
export const VIDEO_TARGETS: Record<keyof VideoDetails, 'video' | 'course'> = {
  'video_upload.started': 'video',
  'video_upload.cancelled': 'video',
  'video_upload.refused': 'video',
  'course.video_attached': 'course',
  'course.video_detached': 'course',
};
