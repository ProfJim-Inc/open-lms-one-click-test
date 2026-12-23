import type {
  AttemptProgress,
  LaunchResponse,
  MyCourse,
  MyLearningSummary,
  Playback,
} from '@open-lms/contracts';
import type { MyCourse as ShownCourse } from '../app/_api/my-course';

export const COURSE_ID = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
export const ATTEMPT_ID = '9f8e7d6c-5b4a-4c3d-9e2f-1a0b9c8d7e6f';
export const ENROLMENT_ID = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e';
export const LAUNCH_ID = '3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f';
export const VIDEO_ID = '5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b';
const STARTED = '2026-12-01T09:00:00.000Z';

/** The server's state of one attempt; pass only what a test cares about. */
export function attemptProgress(over: Partial<AttemptProgress> = {}): AttemptProgress {
  return {
    attemptId: ATTEMPT_ID,
    progress: 0,
    timeSpentSeconds: 0,
    startedAt: STARTED,
    lastActivityAt: STARTED,
    completedAt: null,
    ...over,
  };
}

/** A row of "My courses": a video nobody has started, unless told otherwise. */
export function myCourse(over: Partial<MyCourse> = {}): MyCourse {
  return {
    enrolmentId: ENROLMENT_ID,
    enrolledAt: STARTED,
    completedAt: null,
    state: 'not_started',
    available: true,
    course: {
      id: COURSE_ID,
      title: 'Fire safety at work',
      description: null,
      kind: 'video',
      durationSeconds: 720,
      linkHost: null,
      completion: { rule: 'watched_share', percent: 90 },
    },
    attempt: null,
    ...over,
  };
}

/** A course that is a page on another site, completed by the rule given. */
export function linkCourse(rule: 'on_open' | 'on_confirm', over: Partial<MyCourse> = {}): MyCourse {
  const course = {
    ...myCourse().course,
    title: 'Code of conduct',
    kind: 'link' as const,
    durationSeconds: null,
    linkHost: 'intranet.example.org',
    completion: { rule },
  };
  return myCourse({ course, ...over });
}

/** A coach, roleplay or outside tool: it runs on another server, which reports its result. */
export function launchedCourse(
  kind: 'coach' | 'roleplay' | 'lti',
  over: Partial<MyCourse> = {},
): MyCourse {
  const course = {
    ...myCourse().course,
    title: 'Giving feedback',
    kind,
    durationSeconds: null,
    completion: { rule: kind === 'lti' ? ('tool_reports' as const) : ('on_result' as const) },
  };
  return myCourse({ course, ...over });
}

/** A course of a type this build has never heard of, as the web app keeps it. */
export function newerCourse(over: Partial<ShownCourse> = {}): ShownCourse {
  const course = {
    ...myCourse().course,
    title: 'Workplace podcasts',
    kind: 'other' as const,
    durationSeconds: null,
    completion: null,
  };
  return { ...myCourse(), course, ...over };
}

/** The same course as a newer API sends it. */
export function newerCourseSent(): unknown {
  const sent = newerCourse();
  const completion = { rule: 'heard_share', minutes: 20 };
  return { ...sent, course: { ...sent.course, kind: 'podcast', completion } };
}

/** A course completed before courses had content: no kind, no rule, and it cannot be opened. */
export function legacyCourse(): MyCourse {
  const course = {
    ...myCourse().course,
    title: 'Manual handling',
    kind: null,
    durationSeconds: null,
    completion: null,
  };
  const completedAt = '2025-03-14T09:00:00.000Z';
  return myCourse({ course, state: 'completed', available: false, completedAt });
}

/** What a person's courses add up to: one nobody has started, unless told otherwise. */
export function learningSummary(over: Partial<MyLearningSummary> = {}): MyLearningSummary {
  const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  return {
    asOf: '2026-12-22T10:00:00.000Z',
    courses: { total: 1, notStarted: 1, inProgress: 0, completed: 0 },
    timeSpentSeconds: 0,
    months: months.map((month) => ({ month, completed: 0 })),
    recent: [],
    ...over,
  };
}

/** What a launch answers: a 12 minute video that completes at 90 percent, unless told otherwise. */
export function launchAnswer(over: Partial<LaunchResponse> = {}): LaunchResponse {
  return {
    attempt: attemptProgress(),
    launchId: LAUNCH_ID,
    course: { id: COURSE_ID, title: 'Fire safety at work' },
    content: {
      kind: 'video',
      url: 'https://media.example.org/fire.mp4',
      file: null,
      durationSeconds: 720,
      completionPercent: 90,
    },
    resumePositionSeconds: 0,
    reportEverySeconds: 30,
    playback: null,
    scorm: null,
    cmi5: null,
    ...over,
  };
}

/** Where the browser loads an uploaded video from: good for half an hour, unless told otherwise. */
export function playback(over: Partial<Playback> = {}): Playback {
  return {
    url: '/media/videos/first-address',
    expiresAt: '2026-12-01T09:30:00.000Z',
    expiresInSeconds: 1800,
    contentType: 'video/mp4',
    videoId: VIDEO_ID,
    ...over,
  };
}

/** What a launch answers for a course that plays an uploaded file. */
export function uploadedLaunch(over: Partial<LaunchResponse> = {}): LaunchResponse {
  const file = {
    videoId: VIDEO_ID,
    fileName: 'fire.mp4',
    byteSize: 1000,
    contentType: 'video/mp4' as const,
    durationSeconds: 720,
    uploadedAt: STARTED,
  };
  const content = {
    kind: 'video' as const,
    url: null,
    file,
    durationSeconds: 720,
    completionPercent: 90,
  };
  return launchAnswer({ content, playback: playback(), ...over });
}

/** A course that is an uploaded package, which itself says when it is completed. */
export function packageCourse(kind: 'scorm' | 'cmi5', over: Partial<MyCourse> = {}): MyCourse {
  const course = {
    ...myCourse().course,
    title: 'Handling chemicals',
    kind,
    durationSeconds: null,
    completion: { rule: 'content_reports' as const },
  };
  return myCourse({ course, ...over });
}

export const CONTENT_ORIGIN = 'https://pkg.content.example.org';
// Twelve hours after the launch, by the server's clock.
const EXPIRES = '2026-12-01T21:00:00.000Z';

export function scormAnswer(): LaunchResponse {
  const playerUrl = `${CONTENT_ORIGIN}/s/launch/`;
  return launchAnswer({
    content: { kind: 'scorm' },
    scorm: { scormVersion: '1.2', playerUrl, expiresAt: EXPIRES },
  });
}

/** A cmi5 launch; `site` is where the content itself is. */
export function cmi5Answer(
  launchMethod: 'AnyWindow' | 'OwnWindow' = 'AnyWindow',
  site = CONTENT_ORIGIN,
): LaunchResponse {
  const launchUrl = new URL('/cmi5/play/launch/index.html', site);
  launchUrl.searchParams.set('endpoint', `${CONTENT_ORIGIN}/xapi/`);
  return launchAnswer({
    content: { kind: 'cmi5' },
    cmi5: { launchUrl: launchUrl.href, launchMethod, expiresAt: EXPIRES },
  });
}

/** An outside tool's launch: an address of the LMS, and what to post to it. */
export function ltiAnswer(): LaunchResponse {
  const startUrl = 'https://api.example.org/lti/start';
  return launchAnswer({
    content: { kind: 'lti', toolId: LAUNCH_ID, url: 'https://tool.example.org/launch' },
    lti: { startUrl, launchId: LAUNCH_ID, startKey: 'start-key' },
  });
}
