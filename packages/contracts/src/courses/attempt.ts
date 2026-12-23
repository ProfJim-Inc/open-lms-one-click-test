import { z } from 'zod';
import { Cmi5Launch } from './cmi5.js';
import { CourseContent, CourseKind, MAX_VIDEO_SECONDS } from './content.js';
import { pageOf, PageQuery } from './paging.js';
import { ScormLaunch } from './scorm.js';
import { Playback } from './video.js';

const Timestamp = z.iso.datetime();

export const AttemptParams = z.object({ attemptId: z.guid() });
export type AttemptParams = z.infer<typeof AttemptParams>;

/** One sitting of a course. `attemptId` is the id other parts of the LMS hang results on. */
export const AttemptProgress = z.object({
  attemptId: z.guid(),
  progress: z.number().min(0).max(1),
  timeSpentSeconds: z.number().min(0),
  startedAt: Timestamp,
  lastActivityAt: Timestamp,
  completedAt: Timestamp.nullable(),
});
export type AttemptProgress = z.infer<typeof AttemptProgress>;

/** What to open, where to carry on from, and how often a video player should report. */
export const LaunchResponse = z.object({
  attempt: AttemptProgress,
  course: z.object({ id: z.guid(), title: z.string() }),
  content: CourseContent,
  resumePositionSeconds: z.number().min(0),
  reportEverySeconds: z.int().positive(),
  /** New on every launch. Reports carry it; those of an earlier launch are refused. */
  launchId: z.guid(),
  /**
   * For an LTI course: the browser posts a form to `startUrl` with `launchId` as `launch` and
   * `startKey` as `key`, in the window or frame the tool opens in. The key works once, for a few
   * minutes, and only from an origin the API allows (`LTI_FRAME_ANCESTORS`).
   */
  lti: z.object({ startUrl: z.url(), launchId: z.guid(), startKey: z.string() }).optional(),
  /**
   * Set for a video whose source is an uploaded file. A new file since the last launch starts
   * the video from 0; time already credited still counts toward completion.
   */
  playback: Playback.nullable(),
  /** What to open for a SCORM course; null for any other kind. */
  scorm: ScormLaunch.nullable(),
  /** What to open for a cmi5 course; null for any other kind. */
  cmi5: Cmi5Launch.nullable(),
});
export type LaunchResponse = z.infer<typeof LaunchResponse>;

/** `watchedSeconds` is the player's running total, counted on from the launch's `timeSpentSeconds`. */
export const ProgressReportBody = z.strictObject({
  /** The `launchId` of the launch that started this player. */
  launchId: z.guid(),
  positionSeconds: z.number().min(0).max(MAX_VIDEO_SECONDS),
  watchedSeconds: z.number().min(0).max(MAX_VIDEO_SECONDS),
});
export type ProgressReportBody = z.infer<typeof ProgressReportBody>;

/** How a course is completed, in a form a page can explain to the learner. */
export const LearnerCompletion = z.discriminatedUnion('rule', [
  z.object({ rule: z.enum(['on_open', 'on_confirm', 'on_result', 'content_reports']) }),
  z.object({ rule: z.literal('watched_share'), percent: z.int().min(1).max(100) }),
  z.object({ rule: z.literal('tool_reports') }),
]);
export type LearnerCompletion = z.infer<typeof LearnerCompletion>;

/** How many items a course made of modules has now, and how many of them the person completed. */
export const ItemCounts = z.object({ total: z.int().min(0), completed: z.int().min(0) });
export type ItemCounts = z.infer<typeof ItemCounts>;

/** A course as its learner sees it before opening it. The address comes only with a launch. */
export const MyCourse = z.object({
  enrolmentId: z.guid(),
  enrolledAt: Timestamp,
  completedAt: Timestamp.nullable(),
  state: z.enum(['not_started', 'in_progress', 'completed']),
  /** Whether it can be launched now. False once unpublished: it is shown because it was completed. */
  available: z.boolean(),
  course: z.object({
    id: z.guid(),
    title: z.string(),
    description: z.string().nullable(),
    /**
     * Null for a course made of modules, which has `itemCounts`. Otherwise null only for a course
     * from before courses had content, shown because it was completed.
     */
    kind: CourseKind.nullable(),
    durationSeconds: z.number().int().nullable(),
    /** The site a link or LTI tool opens, for the page to name before the click. Null for other kinds. */
    linkHost: z.string().nullable(),
    completion: LearnerCompletion.nullable(),
  }),
  /** How far the person is, for the course as a whole. */
  attempt: AttemptProgress.nullable(),
  /** Left out unless the course is made of modules. */
  itemCounts: ItemCounts.optional(),
});
export type MyCourse = z.infer<typeof MyCourse>;

const count = z.int().nonnegative();
export const MyProgress = z.union([
  z.object({ total: count, notStarted: count, inProgress: count, completed: count }),
  MyCourse.pick({ state: true, completedAt: true, attempt: true }).extend({ courseId: z.guid() }),
]);
export type MyProgress = z.infer<typeof MyProgress>;

export const MyCourseList = pageOf(MyCourse);
export type MyCourseList = z.infer<typeof MyCourseList>;

/** A course as a progress reader sees it: none of what its author edits. */
export const ReportCourse = z.object({
  id: z.guid(),
  title: z.string(),
  published: z.boolean(),
  /**
   * People enrolled now, in an unpublished course too. Leaves out removed enrolments and
   * deactivated people.
   */
  learners: z.int().min(0),
  /** How many of `learners` completed it. */
  completed: z.int().min(0),
});
export type ReportCourse = z.infer<typeof ReportCourse>;

export const ReportCourseList = pageOf(ReportCourse);
export type ReportCourseList = z.infer<typeof ReportCourseList>;

export const CourseProgressQuery = PageQuery;
export type CourseProgressQuery = z.infer<typeof CourseProgressQuery>;

/** What content reported about how well someone did. A course that reports nothing has none. */
export const ReportedScore = z.object({
  /** Null for a course that is not made of modules. */
  item: z.object({ id: z.guid(), title: z.string() }).nullable(),
  /** 1 is 100%. SCORM 2004 allows less than 0, and an LTI tool more than 1 for extra credit. */
  scaled: z.number().nullable(),
  /** The points as the content gave them. Without `scaled` nobody knows out of how many. */
  raw: z.number().nullable(),
  /** Null when the content does not say, which is always so for an LTI tool. */
  verdict: z.enum(['passed', 'failed']).nullable(),
  /** False while the score may still change on its own: not finished, or not fully graded. */
  final: z.boolean(),
});
export type ReportedScore = z.infer<typeof ReportedScore>;

/** One enrolled person and how far they are. A removed enrolment keeps what it had recorded. */
export const LearnerProgress = z.object({
  enrolmentId: z.guid(),
  userId: z.guid(),
  displayName: z.string().nullable(),
  /** Only for someone without a name, to tell them apart. Null for everyone else. */
  email: z.string().nullable(),
  enrolledAt: Timestamp,
  removedAt: Timestamp.nullable(),
  completedAt: Timestamp.nullable(),
  attempt: AttemptProgress.nullable(),
  /** One for the course, or one for each item that reported any, in the order of the course. */
  scores: z.array(ReportedScore),
});
export type LearnerProgress = z.infer<typeof LearnerProgress>;

export const CourseProgress = pageOf(LearnerProgress);
export type CourseProgress = z.infer<typeof CourseProgress>;

/** One course a person is or was enrolled in, and how far they are. */
export const PersonCourse = LearnerProgress.omit({
  userId: true,
  displayName: true,
  email: true,
}).extend({
  course: ReportCourse.pick({ id: true, title: true, published: true }),
});
export type PersonCourse = z.infer<typeof PersonCourse>;

export const PersonCourseList = pageOf(PersonCourse);
export type PersonCourseList = z.infer<typeof PersonCourseList>;
