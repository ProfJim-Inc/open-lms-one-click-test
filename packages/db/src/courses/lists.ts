import { and, asc, desc, eq, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { personInScope, type UnitScope } from '../unit-scope.js';
import { courseInScope } from './course-scope.js';
import {
  beyond,
  enrolledAtText,
  progressOf,
  type EnrolmentKey,
  type EnrolmentProgress,
} from './enrolment-page.js';
import {
  currentAttempt,
  itemCounts,
  toMyCourse,
  visibleTo,
  type Learner,
  type MyCourse,
} from './my-course.js';
import { toPage, type Page } from './paging.js';

const { attempts, courses, enrolments, users } = schema;

export interface MyCoursesRequest extends Learner {
  after?: EnrolmentKey;
  limit: number;
}

/** One row per enrolment. Retries count once and completion takes precedence. */
export async function summariseMyCourses(db: Database, learner: Learner) {
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(${enrolments.completedAt})::int`,
      inProgress: sql<number>`count(*) filter (where ${enrolments.completedAt} is null and exists (select 1 from ${attempts} where ${attempts.enrolmentId} = ${enrolments.id}))::int`,
    })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .where(visibleTo(learner));
  const { total, completed, inProgress } = counts!;
  return { total, completed, inProgress, notStarted: total - completed - inProgress };
}

/** The person's standing enrolments, newest first: what they can open, and what they completed. */
export async function listMyCourses(
  db: Database,
  request: MyCoursesRequest,
): Promise<Page<MyCourse, EnrolmentKey>> {
  const rows = await db
    .select({
      enrolment: enrolments,
      course: courses,
      attempt: attempts,
      itemCounts,
      at: enrolledAtText,
    })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .leftJoin(attempts, currentAttempt)
    .where(and(visibleTo(request), beyond(request.after, '<')))
    .orderBy(desc(enrolments.createdAt), desc(enrolments.id))
    .limit(request.limit + 1);
  const page = toPage(rows, request.limit, (row) => ({ at: row.at, id: row.enrolment.id }));
  const items = page.items.map(toMyCourse);
  return { items, next: page.next };
}

export interface LearnerProgress extends EnrolmentProgress {
  userId: string;
  displayName: string | null;
  /** Only for someone without a name. */
  email: string | null;
}

export interface CourseLearnersRequest {
  scope: UnitScope;
  courseId: string;
  after?: EnrolmentKey;
  limit: number;
}

async function covers(db: Database, scope: UnitScope, courseId: string): Promise<boolean> {
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(
      and(
        eq(courses.id, courseId),
        eq(courses.organisationId, scope.organisationId),
        courseInScope(scope, courses.id),
      ),
    );
  return course !== undefined;
}

/** Everyone in scope ever enrolled, oldest first. Undefined when the scope has no such course. */
export async function listCourseLearners(
  db: Database,
  { scope, courseId, after, limit }: CourseLearnersRequest,
): Promise<Page<LearnerProgress, EnrolmentKey> | undefined> {
  if (!(await covers(db, scope, courseId))) {
    return undefined;
  }
  const rows = await db
    .select({
      enrolment: enrolments,
      displayName: users.displayName,
      email: sql<string | null>`case when ${users.displayName} is null then ${users.email} end`,
      attempt: attempts,
      at: enrolledAtText,
    })
    .from(enrolments)
    .innerJoin(users, eq(users.id, enrolments.userId))
    .leftJoin(attempts, currentAttempt)
    .where(
      and(
        eq(enrolments.courseId, courseId),
        eq(enrolments.organisationId, scope.organisationId),
        personInScope(scope, enrolments.userId),
        beyond(after, '>'),
      ),
    )
    .orderBy(asc(enrolments.createdAt), asc(enrolments.id))
    .limit(limit + 1);
  const page = toPage(rows, limit, (row) => ({ at: row.at, id: row.enrolment.id }));
  const items = page.items.map((row) => ({
    ...progressOf(row),
    userId: row.enrolment.userId,
    displayName: row.displayName,
    email: row.email,
  }));
  return { items, next: page.next };
}
