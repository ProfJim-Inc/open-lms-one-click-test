import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type TestDb } from './test-db.js';

const {
  learningPathAssignments,
  learningPathCourses,
  learningPathCoverage,
  learningPathLearners,
  learningPaths,
} = schema;

const coverageOf = (assignmentId: string, userId: string) =>
  and(eq(learningPathCoverage.assignmentId, assignmentId), eq(learningPathCoverage.userId, userId));

export async function seedPath(
  db: TestDb,
  organisationId: string,
  courseIds: string[] = [],
  title = 'Compliance 2027',
): Promise<string> {
  const [path] = await db.insert(learningPaths).values({ organisationId, title }).returning();
  if (courseIds.length > 0) {
    await db.insert(learningPathCourses).values(
      courseIds.map((courseId, position) => ({
        organisationId,
        pathId: path.id,
        courseId,
        position,
      })),
    );
  }
  return path.id;
}

export type AssignmentValues =
  | { kind: 'person'; userId: string }
  | { kind: 'group'; groupId: string }
  | { kind: 'unit'; orgUnitId: string; includeDescendants?: boolean }
  | { kind: 'organisation' };

export interface DueValues {
  dueAt?: Date | null;
  dueDays?: number | null;
}

/** An assignment written straight to the table, as any writer could. */
export async function seedAssignment(
  db: TestDb,
  organisationId: string,
  pathId: string,
  target: AssignmentValues,
  due: DueValues = {},
): Promise<string> {
  const [row] = await db
    .insert(learningPathAssignments)
    .values({ organisationId, pathId, ...target, ...due })
    .returning();
  return row.id;
}

export async function dropAssignment(db: TestDb, id: string): Promise<void> {
  await db.delete(learningPathAssignments).where(eq(learningPathAssignments.id, id));
}

export async function redate(db: TestDb, id: string, due: DueValues): Promise<void> {
  await db.update(learningPathAssignments).set(due).where(eq(learningPathAssignments.id, id));
}

/** The people on the path now, in id order. */
export async function onPath(db: TestDb, pathId: string): Promise<string[]> {
  const rows = await db
    .select({ userId: learningPathLearners.userId })
    .from(learningPathLearners)
    .where(and(eq(learningPathLearners.pathId, pathId), isNull(learningPathLearners.removedAt)))
    .orderBy(asc(learningPathLearners.userId));
  return rows.map((row) => row.userId);
}

export async function learnerOf(db: TestDb, pathId: string, userId: string) {
  const [row] = await db
    .select()
    .from(learningPathLearners)
    .where(and(eq(learningPathLearners.pathId, pathId), eq(learningPathLearners.userId, userId)));
  return row;
}

export async function setCourses(
  db: TestDb,
  organisationId: string,
  pathId: string,
  courseIds: string[],
): Promise<void> {
  await db.delete(learningPathCourses).where(eq(learningPathCourses.pathId, pathId));
  if (courseIds.length > 0) {
    await db
      .insert(learningPathCourses)
      .values(
        courseIds.map((courseId, position) => ({ organisationId, pathId, courseId, position })),
      );
  }
}

export interface PathsApplied {
  added: number;
  restored: number;
  removed: number;
  redated: number;
}

/** Applies every assignment of the organisation again, as a repair would. */
export async function applyAllPaths(db: TestDb, organisationId: string): Promise<PathsApplied> {
  const result = await db.execute(
    sql`select added, restored, removed, redated
        from learning_paths_apply(${organisationId}, null, null)`,
  );
  return result.rows[0] as unknown as PathsApplied;
}

export const hoursFrom = (from: Date, hours: number): Date =>
  new Date(from.getTime() + hours * 3_600_000);

/** Marks the person's enrolment in the course completed, that many hours ago. */
export async function completeCourse(
  db: TestDb,
  userId: string,
  courseId: string,
  hoursAgo = 0,
): Promise<void> {
  const { rows } = await db.execute(
    sql`update enrolments set completed_at = now() - ${hoursAgo} * interval '1 hour'
        where user_id = ${userId} and course_id = ${courseId} returning id`,
  );
  if (rows.length !== 1) {
    throw new Error('the person is not enrolled in that course');
  }
}

/** Moves the start of an assignment for a person into the past. */
export async function coveredDaysAgo(
  db: TestDb,
  assignmentId: string,
  userId: string,
  days: number,
): Promise<void> {
  const since = sql`now() - ${days} * interval '24 hours'`;
  await db.update(learningPathCoverage).set({ since }).where(coverageOf(assignmentId, userId));
}

/** Moves when a person left what an assignment is for into the past. */
export async function leftHoursAgo(
  db: TestDb,
  assignmentId: string,
  userId: string,
  hours: number,
): Promise<void> {
  const endedAt = sql`now() - ${hours} * interval '1 hour'`;
  await db.update(learningPathCoverage).set({ endedAt }).where(coverageOf(assignmentId, userId));
}

/** As if the people an assignment covers had it before that date, and the date has passed. */
export async function letDuePass(db: TestDb, assignmentId: string, at: Date): Promise<void> {
  await db
    .update(learningPathCoverage)
    .set({ since: at })
    .where(eq(learningPathCoverage.assignmentId, assignmentId));
  await redate(db, assignmentId, { dueAt: at, dueDays: null });
}

/** The database's clock, for comparing with what it stored. */
export async function dbNow(db: TestDb): Promise<Date> {
  const result = await db.execute(sql`select now() as now`);
  return new Date((result.rows[0] as { now: string }).now);
}
