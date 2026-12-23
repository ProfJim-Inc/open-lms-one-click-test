import type { VideoUpload } from '@open-lms/contracts';
import { readableSize } from './amounts';
import type { FileProblem } from './look';

export const UPLOAD_COPY = {
  upload: 'Upload a video',
  replace: 'Replace the video',
  lead: 'Choose a file from this device. It is kept on this LMS.',
  replaceLead: 'Learners keep what they have done. The new video starts from its beginning.',
  overLink: 'This replaces the link the course opens now.',
  published: 'This course is published, so learners get the new video as soon as it is ready.',
  file: 'Video file',
  hint: 'MP4 (H.264) or WebM. The length is read from the file.',
  drop: 'Drag a video here',
  choose: 'Choose a file',
  open: 'Not finished yet',
  openHint: 'To carry on, choose the same file again. What was sent is kept.',
  lastWins: 'You can send more than one file. The last to finish becomes the course video.',
  starting: 'Getting ready',
  pause: 'Pause',
  carryOn: 'Carry on',
  cancel: 'Cancel upload',
  cancelTitle: 'Cancel this upload?',
  cancelBody: 'What was sent so far is removed. The course stays as it is.',
  keep: 'Keep it',
  leaveTitle: 'Leave while the video is being sent?',
  leaveBody:
    'Sending stops when you leave. What was sent is kept for 24 hours: come back and choose the same file to carry on.',
  leave: 'Leave',
  stay: 'Stay here',
  checkingTitle: 'Checking the video',
  checkingBody: 'Everything is sent. The LMS now checks that it can be played.',
  elsewhere: 'This file is being sent in another tab. Carry on there, or close that tab first.',
  offline: 'No connection. It carries on by itself when the connection is back.',
  server: 'The LMS is not answering. It keeps trying by itself.',
  storage:
    'The LMS cannot store the video right now. Its storage may be full: ask an admin to make room. It keeps trying by itself.',
  paused: 'Paused. What was sent is kept for 24 hours.',
  stayHere: 'Keep this page open until it is done.',
  doneTitle: 'The video is in the course',
  toCourse: 'Go to the course',
  cancelled: 'Upload canceled.',
  notCancelled: 'It could not be canceled. Try again in a moment.',
} as const;

const FILE_PROBLEMS: Readonly<Record<FileProblem, string>> = {
  empty: 'This file is empty. Choose another one.',
  too_big: 'This file is too big to upload. Export it at a lower quality, then choose it again.',
  quicktime:
    'This is a QuickTime video (.mov), which not every browser plays. Export it as MP4 (H.264), then choose that file.',
  not_video: 'This is not an MP4 or WebM video. Export it as MP4 (H.264), then choose that file.',
  unreadable: 'This file cannot be read. It may have been moved, or its drive was removed.',
};
export const fileProblemText = (problem: FileProblem): string => FILE_PROBLEMS[problem];

const REFUSALS: Readonly<Record<string, string>> = {
  payload_too_large:
    'This file is over the size this LMS takes. Export it at a lower quality, or ask the person who runs the LMS to raise the limit.',
  over_limit:
    'A setting of this LMS stops the upload. Ask the person who runs it to let uploads of 9 MB at a time through, then choose the same file again. What was sent is kept.',
  blocked:
    'Something in front of this LMS, such as a firewall or a proxy, refuses the upload. Ask the person who runs the LMS to let it through, then choose the same file again. What was sent is kept.',
  unsupported_video: FILE_PROBLEMS.not_video,
  video_unreadable:
    'The video was sent, but it cannot be played here. It may be damaged, have no length, or use a format such as HEVC (H.265). Export it as MP4 (H.264), then upload it again.',
  not_found:
    'This upload is no longer there. Someone may have canceled it or deleted the course, the LMS may not be able to play the file, or a day passed without anything sent. Look at the course before you start again.',
  conflict:
    'This video cannot be added. The course may have been divided into modules, people may have started it with other content, or too many uploads are open. Look at the course, cancel an open upload, or use another course.',
  unauthenticated: 'Your session has ended. Sign in again in another tab, then carry on here.',
  forbidden: 'You can no longer change this course. Your roles may have changed.',
  storage_unavailable:
    'The LMS cannot store files right now. Its storage may be full: ask an admin to make room, then try again.',
  unreachable: 'The LMS could not be reached. Check your connection, then try again.',
  file_unreadable: 'The file changed or was moved while it was being sent. Choose it again.',
};
/** Why the API or the browser would not go on, in words of our own. */
export const refusalText = (code: string): string =>
  Object.hasOwn(REFUSALS, code)
    ? (REFUSALS[code] ?? '')
    : 'Something went wrong on our side. Try again in a moment.';

export function receivedText(upload: VideoUpload): string {
  if (upload.state === 'completing') {
    return 'Being checked';
  }
  const percent = Math.floor((upload.receivedParts.length / upload.partCount) * 100);
  return `${readableSize(upload.byteSize)}, ${percent}% sent`;
}

const HOUR_MS = 3_600_000;
/** In hours and not as a time of day, which the web server would write in its own time zone. */
export function keptFor(upload: VideoUpload, now: number): string {
  const hours = Math.floor((Date.parse(upload.expiresAt) - now) / HOUR_MS);
  if (hours < 1) {
    return 'Kept for less than an hour';
  }
  return `Kept for ${hours} more ${hours === 1 ? 'hour' : 'hours'}`;
}
