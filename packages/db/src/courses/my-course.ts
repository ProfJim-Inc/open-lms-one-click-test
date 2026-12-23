import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { type AttemptState } from './attempt-state.js';
import { type CourseKindName } from './authoring.js';
import { type LaunchRequest } from './launch.js';

const { attempts, courses, enrolments } = schema;

type AttemptRecord = typeof attempts.$inferSelect;
type CourseRecord = typeof courses.$inferSelect;
type EnrolmentRecord = typeof enrolments.$inferSelect;

export interface Learner {
  organisationId: string;
  userId: string;
}

/** The enrolments a person sees as theirs. For a read of `enrolments` with `courses`. */
export function visibleTo({ userId, organisationId }: Learner) {
  return and(
    eq(enrolments.userId, userId),
    eq(enrolments.organisationId, organisationId),
    isNull(enrolments.removedAt),
    or(courses.published, isNotNull(enrolments.completedAt)),
  );
}

// The current attempt of an enrolment: the one with the highest number, its items' rows aside.
export const currentAttempt = and(
  eq(attempts.enrolmentId, enrolments.id),
  isNull(attempts.itemId),
  sql`${attempts.number} = (select max(n.number) from attempts n
    where n.enrolment_id = ${enrolments.id} and n.item_id is null)`,
);

/** How many items a course made of modules has now, and how many of them the person completed. */
export interface ItemCounts {
  total: number;
  completed: number;
}

/** Null for a course that is not made of modules. For a read of `courses` with `enrolments`. */
export const itemCounts = sql<ItemCounts | null>`case when ${courses.hasModules} then (
  select jsonb_build_object('total', count(*), 'completed', count(a.completed_at))
  from course_items i
  left join attempts a on a.item_id = i.id and a.enrolment_id = ${enrolments.id}
  where i.course_id = ${courses.id} and i.removed_at is null) end`;

export function attemptStateOf(attempt: AttemptRecord | null): AttemptState | null {
  if (!attempt) {
    return null;
  }
  const position = Number(attempt.state.positionSeconds ?? 0);
  return {
    id: attempt.id,
    progress: attempt.progress,
    timeSpentSeconds: attempt.timeSpentSeconds,
    positionSeconds: Number.isFinite(position) ? position : 0,
    startedAt: attempt.startedAt,
    lastActivityAt: attempt.lastActivityAt,
    completedAt: attempt.completedAt,
  };
}

/** How a course is completed, in words a page can explain. */
export type LearnerCompletion =
  | { rule: 'on_open' | 'on_confirm' | 'on_result' | 'content_reports' | 'tool_reports' }
  | { rule: 'watched_share'; percent: number };

/** A course as its learner sees it before opening it. The address comes only with a launch. */
export interface MyCourse {
  enrolmentId: string;
  enrolledAt: Date;
  completedAt: Date | null;
  state: 'not_started' | 'in_progress' | 'completed';
  /** False once the course is unpublished: it is shown because it was completed. */
  available: boolean;
  course: {
    id: string;
    title: string;
    description: string | null;
    /** Null for a course made of modules, or one from before courses had content. */
    kind: CourseKindName | null;
    durationSeconds: number | null;
    /** The site a link or LTI tool opens, for the page to name before the click. Null for other kinds. */
    linkHost: string | null;
    completion: LearnerCompletion | null;
  };
  /** How far the person is with the course as a whole. */
  attempt: AttemptState | null;
  itemCounts?: ItemCounts;
}

interface MyCourseRow {
  enrolment: EnrolmentRecord;
  course: CourseRecord;
  attempt: AttemptRecord | null;
  itemCounts: ItemCounts | null;
}

type Played<Kind> = Pick<CourseRecord, 'completionPercent' | 'completionRule' | 'contentUrl'> & {
  kind: Kind;
};

/** How content is completed: a course's own, or an item's. */
export function completionOf(course: Played<CourseKindName>): LearnerCompletion {
  if (course.kind === 'scorm' || course.kind === 'cmi5') {
    return { rule: 'content_reports' };
  }
  if (course.kind === 'video') {
    return { rule: 'watched_share', percent: course.completionPercent ?? 100 };
  }
  if (course.kind === 'lti') {
    return { rule: 'tool_reports' };
  }
  if (course.completionRule === 'on_result') {
    return { rule: 'on_result' };
  }
  return { rule: course.completionRule === 'on_open' ? 'on_open' : 'on_confirm' };
}

export function linkHostOf(course: Played<CourseKindName | null>): string | null {
  const isLink = (course.kind === 'link' || course.kind === 'lti') && course.contentUrl !== null;
  return isLink && URL.canParse(course.contentUrl as string)
    ? new URL(course.contentUrl as string).hostname
    : null;
}

function stateOf({ enrolment, attempt }: MyCourseRow): MyCourse['state'] {
  if (enrolment.completedAt) {
    return 'completed';
  }
  return attempt ? 'in_progress' : 'not_started';
}

export function toMyCourse(row: MyCourseRow): MyCourse {
  const { enrolment, course, attempt, itemCounts: counts } = row;
  const { kind } = course;
  return {
    enrolmentId: enrolment.id,
    enrolledAt: enrolment.createdAt,
    completedAt: enrolment.completedAt,
    state: stateOf(row),
    available: course.published,
    course: {
      id: course.id,
      title: course.title,
      description: course.description,
      kind,
      durationSeconds: course.durationSeconds,
      linkHost: linkHostOf(course),
      completion: kind === null ? null : completionOf({ ...course, kind }),
    },
    attempt: attemptStateOf(attempt),
    ...(counts ? { itemCounts: counts } : {}),
  };
}

export type MyCourseResult =
  | { status: 'found'; course: MyCourse }
  | { status: 'not_found' | 'not_enrolled' | 'not_published' };

/** One of the person's courses as their list shows it. It only reads: nothing starts or completes. */
export async function findMyCourse(db: Database, request: LaunchRequest): Promise<MyCourseResult> {
  const [row] = await db
    .select({ course: courses, enrolment: enrolments, attempt: attempts, itemCounts })
    .from(courses)
    .leftJoin(
      enrolments,
      and(
        eq(enrolments.courseId, courses.id),
        eq(enrolments.userId, request.userId),
        eq(enrolments.organisationId, request.organisationId),
        isNull(enrolments.removedAt),
      ),
    )
    .leftJoin(attempts, currentAttempt)
    .where(
      and(eq(courses.id, request.courseId), eq(courses.organisationId, request.organisationId)),
    );
  if (!row) {
    return { status: 'not_found' };
  }
  const { enrolment, ...rest } = row;
  if (!enrolment) {
    return { status: 'not_enrolled' };
  }
  // The list's rule: a course that is not published is shown only to those who completed it.
  if (!(rest.course.published || enrolment.completedAt)) {
    return { status: 'not_published' };
  }
  return { status: 'found', course: toMyCourse({ enrolment, ...rest }) };
}
