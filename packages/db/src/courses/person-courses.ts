import { and, desc, eq } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { personInScope, type UnitScope } from '../unit-scope.js';
import {
  beyond,
  enrolledAtText,
  progressOf,
  type EnrolmentKey,
  type EnrolmentProgress,
} from './enrolment-page.js';
import { currentAttempt } from './my-course.js';
import { toPage, type Page } from './paging.js';

const { attempts, courses, enrolments, users } = schema;

export interface PersonCourse extends EnrolmentProgress {
  course: { id: string; title: string; published: boolean };
}

export interface PersonCoursesRequest {
  scope: UnitScope;
  userId: string;
  after?: EnrolmentKey;
  limit: number;
}

async function covers(db: Database, scope: UnitScope, userId: string): Promise<boolean> {
  const [person] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, userId),
        eq(users.organisationId, scope.organisationId),
        personInScope(scope, users.id),
      ),
    );
  return person !== undefined;
}

/**
 * Every course one person was ever enrolled in, newest first, with how far they are. Undefined
 * when the person is not in the scope.
 */
export async function listPersonCourses(
  db: Database,
  { scope, userId, after, limit }: PersonCoursesRequest,
): Promise<Page<PersonCourse, EnrolmentKey> | undefined> {
  if (!(await covers(db, scope, userId))) {
    return undefined;
  }
  const rows = await db
    .select({
      enrolment: enrolments,
      course: { id: courses.id, title: courses.title, published: courses.published },
      attempt: attempts,
      at: enrolledAtText,
    })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .leftJoin(attempts, currentAttempt)
    .where(
      and(
        eq(enrolments.userId, userId),
        eq(enrolments.organisationId, scope.organisationId),
        // Again, for someone who left the scope since the look above.
        personInScope(scope, enrolments.userId),
        beyond(after, '<'),
      ),
    )
    .orderBy(desc(enrolments.createdAt), desc(enrolments.id))
    .limit(limit + 1);
  const page = toPage(rows, limit, (row) => ({ at: row.at, id: row.enrolment.id }));
  return {
    items: page.items.map((row) => ({ ...progressOf(row), course: row.course })),
    next: page.next,
  };
}
