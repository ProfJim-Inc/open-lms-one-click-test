// The learner's course routes, answered the way the real API answers them: the same refusals in
// the same order, and the same rule for how much play time one report can add.
import { randomUUID } from 'node:crypto';
import type {
  AttemptProgress,
  CourseContent,
  LaunchResponse,
  MyCourse,
  MyCourseList,
  ProgressReportBody,
} from '@open-lms/contracts';
import {
  isKnownCourse,
  itemsOf,
  withItems,
  type MockAttempt,
  type MockEnrolment,
} from './courses.ts';
import { isPackage, openPackage } from './packages.ts';
import { playbackOf } from './playback.ts';
import type { MockFailure } from './personas.ts';
import type { Session } from './sessions.ts';

export type Answer = { ok: true; body: unknown } | { ok: false; failure: MockFailure };

/** The real API asks for a report every 30 seconds; a test cannot wait that long. */
export const REPORT_EVERY_SECONDS = 1;
export const REAL_REPORT_EVERY_SECONDS = 30;
const MAX_CREDIT_SECONDS = 90;
const GRACE_SECONDS = 1;
const DEFAULT_PAGE_SIZE = 25;
const MAX_SECONDS = 86_400;

const refuse = (status: number, code: string): Answer => ({ ok: false, failure: { status, code } });
export const NOT_FOUND = refuse(404, 'not_found');
const NOT_ENROLLED = refuse(403, 'not_enrolled');
const NOT_PUBLISHED = refuse(409, 'course_not_published');
const CONFLICT = refuse(409, 'conflict');
const SUPERSEDED = refuse(409, 'launch_superseded');
export const NOT_VALID = refuse(400, 'validation_failed');
const BROKEN = refuse(500, 'internal');
const NOT_SET_UP = refuse(503, 'content_unavailable');

export const ok = <T>(body: T): Answer => ({ ok: true, body });

function shown(attempt: MockAttempt): AttemptProgress {
  return {
    attemptId: attempt.attemptId,
    progress: attempt.progress,
    timeSpentSeconds: attempt.timeSpentSeconds,
    startedAt: attempt.startedAt,
    lastActivityAt: attempt.lastActivityAt,
    completedAt: attempt.completedAt,
  };
}

export function completionOf(content: CourseContent | null): MyCourse['course']['completion'] {
  if (content === null) {
    return null;
  }
  if (content.kind === 'lti') {
    return { rule: 'tool_reports' };
  }
  if (content.kind === 'video') {
    return { rule: 'watched_share', percent: content.completionPercent };
  }
  if (content.kind === 'link') {
    return { rule: content.completionRule };
  }
  // A package says so itself; a coach or roleplay completes on the result its server sends back.
  return { rule: isPackage(content) ? 'content_reports' : 'on_result' };
}

/** The attempt of a course or an item; a course made of modules follows from its items. */
export function attemptOf(enrolment: MockEnrolment): AttemptProgress | null {
  const items = itemsOf(enrolment);
  const attempts = items.flatMap(({ attempt }) => (attempt === null ? [] : [attempt]));
  const [first] = attempts;
  if (first === undefined) {
    return enrolment.attempt ? shown(enrolment.attempt) : null;
  }
  const sum = (of: (attempt: MockAttempt) => number): number =>
    attempts.reduce((total, attempt) => total + of(attempt), 0);
  return {
    ...shown(first),
    attemptId: enrolment.enrolmentId,
    progress: Math.min(1, sum(({ progress }) => progress) / items.length),
    timeSpentSeconds: sum(({ timeSpentSeconds }) => timeSpentSeconds),
    completedAt: enrolment.completedAt,
  };
}

// The course is done once every item is, and stays done when one is added later.
function settle(enrolment: MockEnrolment): void {
  const items = itemsOf(enrolment);
  if (items.length > 0 && items.every(({ completedAt }) => completedAt !== null)) {
    enrolment.completedAt ??= new Date().toISOString();
  }
}

export function stateOf(enrolment: MockEnrolment): MyCourse['state'] {
  settle(enrolment);
  if (enrolment.completedAt !== null) {
    return 'completed';
  }
  return attemptOf(enrolment) ? 'in_progress' : 'not_started';
}

function toMyCourse(enrolment: MockEnrolment): MyCourse {
  const { course } = enrolment;
  const { content } = course;
  const items = itemsOf(enrolment);
  const state = stateOf(enrolment);
  const completed = items.filter(({ completedAt }) => completedAt !== null).length;
  return {
    enrolmentId: enrolment.enrolmentId,
    enrolledAt: enrolment.enrolledAt,
    completedAt: enrolment.completedAt,
    state,
    available: course.published,
    course: {
      id: course.id,
      title: course.title,
      description: course.description,
      kind: content?.kind ?? null,
      durationSeconds: content?.kind === 'video' ? content.durationSeconds : null,
      linkHost:
        content?.kind === 'link' || content?.kind === 'lti' ? new URL(content.url).hostname : null,
      completion: completionOf(content),
    },
    attempt: attemptOf(enrolment),
    ...(items.length > 0 ? { itemCounts: { total: items.length, completed } } : {}),
  };
}

const encodeCursor = (after: number): string =>
  Buffer.from(JSON.stringify({ after })).toString('base64url');

function decodeCursor(cursor: string | null): number {
  if (cursor === null) {
    return 0;
  }
  try {
    const key = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      after?: unknown;
    };
    return typeof key.after === 'number' && Number.isInteger(key.after) && key.after > 0
      ? key.after
      : Number.NaN;
  } catch {
    return Number.NaN;
  }
}

/** The caller's courses: the published ones, and any they completed. */
export const seenBy = ({ enrolments }: Session): MockEnrolment[] =>
  enrolments.filter(
    ({ removed, course, completedAt }) => !removed && (course.published || completedAt !== null),
  );

/** A page of the caller's courses. */
export function listCourses(session: Session, url: URL): Answer {
  if (session.failLists > 0) {
    session.failLists -= 1;
    return BROKEN;
  }
  const start = decodeCursor(url.searchParams.get('cursor'));
  const limit = Number(url.searchParams.get('limit') ?? DEFAULT_PAGE_SIZE);
  if (Number.isNaN(start) || !Number.isInteger(limit) || limit < 1) {
    return NOT_VALID;
  }
  const mine = seenBy(session);
  const end = start + limit;
  const page: MyCourseList = {
    items: mine.slice(start, end).map(toMyCourse),
    nextCursor: end < mine.length ? encodeCursor(end) : null,
  };
  return ok(page);
}

/** The caller's own skills, each with a level, a target or both. */
export function readProfile(session: Session): Answer {
  if (session.failProfiles > 0) {
    session.failProfiles -= 1;
    return BROKEN;
  }
  return ok(session.profile);
}

const byCourse = (session: Session, courseId: string): MockEnrolment | undefined =>
  session.enrolments.find((enrolment) => enrolment.course.id === courseId);

const byAttempt = (session: Session, attemptId: string): MockEnrolment | undefined =>
  withItems(session.enrolments).find((enrolment) => enrolment.attempt?.attemptId === attemptId);

/** One course before it is opened. It only reads: nothing starts and nothing completes. */
export function readCourse(session: Session, courseId: string): Answer {
  const found = byCourse(session, courseId);
  if (!found) {
    return isKnownCourse(courseId) ? NOT_ENROLLED : NOT_FOUND;
  }
  if (found.removed) {
    return NOT_ENROLLED;
  }
  return found.course.published || found.completedAt !== null
    ? ok(toMyCourse(found))
    : NOT_PUBLISHED;
}

// Enrolment is looked at before the course's state, as the real API does.
export function courseRefusal(found: MockEnrolment | undefined, courseId = ''): Answer | null {
  if (!found) {
    return isKnownCourse(courseId) ? NOT_ENROLLED : NOT_FOUND;
  }
  if (found.removed) {
    return NOT_ENROLLED;
  }
  return found.course.published ? null : NOT_PUBLISHED;
}

// A link is all done once completed; a video keeps the share of it that was really played.
function complete(enrolment: MockEnrolment, attempt: MockAttempt, now: string): void {
  if (enrolment.course.content?.kind === 'link') {
    attempt.progress = 1;
  }
  attempt.completedAt ??= now;
  enrolment.completedAt ??= now;
}

function newAttempt(now: string): MockAttempt {
  return {
    attemptId: randomUUID(),
    progress: 0,
    timeSpentSeconds: 0,
    startedAt: now,
    lastActivityAt: now,
    completedAt: null,
    positionSeconds: 0,
    claimedSeconds: null,
    launchId: null,
    videoId: null,
  };
}

function startLaunch(found: MockEnrolment, launchId: string): MockAttempt {
  const now = new Date().toISOString();
  const attempt = found.attempt ?? newAttempt(now);
  found.attempt = attempt;
  // A new player counts on from the credited time.
  Object.assign(attempt, { lastActivityAt: now, claimedSeconds: null, launchId });
  const { content } = found.course;
  if (content?.kind === 'link' && content.completionRule === 'on_open') {
    complete(found, attempt, now);
  }
  return attempt;
}

// This launch plays these kinds. The real API refuses any other kind, and writes nothing.
const isPlayedHere = (content: CourseContent): boolean =>
  content.kind === 'link' || content.kind === 'video' || isPackage(content);

/** Starts the attempt or carries on with it, and says what to open. */
export function launchFound(session: Session, found: MockEnrolment): Answer {
  if (session.failLaunches > 0) {
    session.failLaunches -= 1;
    return BROKEN;
  }
  const { content } = found.course;
  if (content === null) {
    return NOT_PUBLISHED;
  }
  if (!isPlayedHere(content)) {
    return CONFLICT;
  }
  if (session.packagesOff && isPackage(content)) {
    return NOT_SET_UP;
  }
  const launchId = randomUUID();
  const attempt = startLaunch(found, launchId);
  // Another file than before starts from 0, so this comes before the place is read.
  const playback = playbackOf(session, found);
  const body: LaunchResponse = {
    attempt: shown(attempt),
    launchId,
    course: { id: found.course.id, title: found.course.title },
    content,
    resumePositionSeconds: attempt.positionSeconds,
    reportEverySeconds: session.reportEverySeconds,
    playback,
    ...openPackage(found.course, launchId, session.launchLastsSeconds),
  };
  return ok(body);
}

/** Opens one of the caller's courses. */
export function launchCourse(session: Session, courseId: string): Answer {
  const found = byCourse(session, courseId);
  const refused = courseRefusal(found, courseId);
  return refused || !found ? (refused ?? NOT_FOUND) : launchFound(session, found);
}

const REPORT_KEYS = new Set(['launchId', 'positionSeconds', 'watchedSeconds']);
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isSeconds = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= MAX_SECONDS;

function isReport(body: unknown): body is ProgressReportBody {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  const report = body as Record<string, unknown>;
  const onlyThese = Object.keys(report).every((key) => REPORT_KEYS.has(key));
  const named = typeof report.launchId === 'string' && GUID.test(report.launchId);
  return (
    onlyThese && named && isSeconds(report.positionSeconds) && isSeconds(report.watchedSeconds)
  );
}

type Video = Extract<CourseContent, { kind: 'video' }>;

// The real rule: no more than was claimed, than has really passed since the last report, or
// than the cap. The body can claim play time, never progress or completion.
function credit(enrolment: MockEnrolment, attempt: MockAttempt, report: ProgressReportBody): void {
  const { durationSeconds, completionPercent } = enrolment.course.content as Video;
  const duration = durationSeconds ?? Number.POSITIVE_INFINITY;
  const now = Date.now();
  const passed = Math.max(0, (now - Date.parse(attempt.lastActivityAt)) / 1000);
  const claimed = Math.max(0, report.watchedSeconds - attempt.timeSpentSeconds);
  const credited = attempt.timeSpentSeconds + Math.min(claimed, passed, MAX_CREDIT_SECONDS);
  // Credit is counted from this clock: a report that adds nothing leaves it.
  if (credited > attempt.timeSpentSeconds) {
    attempt.lastActivityAt = new Date(now).toISOString();
  }
  attempt.timeSpentSeconds = credited;
  attempt.progress = Math.max(attempt.progress, Math.min(1, credited / duration));
  if (report.watchedSeconds >= (attempt.claimedSeconds ?? 0)) {
    attempt.positionSeconds = Math.min(report.positionSeconds, duration);
    attempt.claimedSeconds = report.watchedSeconds;
  }
  const share = (duration * completionPercent) / 100;
  if (credited >= Math.max(share - GRACE_SECONDS, share / 2)) {
    complete(enrolment, attempt, new Date(now).toISOString());
  }
}

// A completed attempt answers what it holds; only the latest launch of a video can add to it.
function heldBack(
  found: MockEnrolment,
  attempt: MockAttempt,
  body: ProgressReportBody,
): Answer | null {
  if (attempt.completedAt !== null) {
    return ok(shown(attempt));
  }
  if (body.launchId !== attempt.launchId) {
    return SUPERSEDED;
  }
  return found.course.content?.kind === 'video' ? null : CONFLICT;
}

/** The video player's heartbeat. */
export function reportProgress(session: Session, attemptId: string, body: unknown): Answer {
  if (!isReport(body)) {
    return NOT_VALID;
  }
  if (session.failReports > 0) {
    session.failReports -= 1;
    return BROKEN;
  }
  const found = byAttempt(session, attemptId);
  const refused = courseRefusal(found);
  if (refused || !found?.attempt) {
    return refused ?? NOT_FOUND;
  }
  const held = heldBack(found, found.attempt, body);
  if (held) {
    return held;
  }
  credit(found, found.attempt, body);
  if (session.loseAnswers > 0) {
    session.loseAnswers -= 1;
    return BROKEN;
  }
  return ok(shown(found.attempt));
}

/** "I have finished this", for a course whose rule is the learner's confirmation. */
export function confirmCompletion(session: Session, attemptId: string): Answer {
  const found = byAttempt(session, attemptId);
  const refused = courseRefusal(found);
  if (refused || !found?.attempt) {
    return refused ?? NOT_FOUND;
  }
  const { content } = found.course;
  if (found.attempt.completedAt !== null) {
    return ok(shown(found.attempt));
  }
  if (content?.kind !== 'link' || content.completionRule !== 'on_confirm') {
    return CONFLICT;
  }
  const now = new Date().toISOString();
  found.attempt.lastActivityAt = now;
  complete(found, found.attempt, now);
  return ok(shown(found.attempt));
}

/** A new address for the uploaded video of the player with the latest launch. */
export function renewPlayback(session: Session, attemptId: string, body: unknown): Answer {
  const found = byAttempt(session, attemptId);
  const refused = courseRefusal(found);
  if (refused || !found?.attempt) {
    return refused ?? NOT_FOUND;
  }
  const { content } = found.course;
  if (content?.kind !== 'video' || content.file === null) {
    return CONFLICT;
  }
  const { launchId } = (body ?? {}) as { launchId?: unknown };
  return launchId === found.attempt.launchId ? ok(playbackOf(session, found)) : SUPERSEDED;
}
