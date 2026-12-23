import { eq } from 'drizzle-orm';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';
import { currentAttempt, visibleTo, type Learner } from './my-course.js';

const { attempts, courses, enrolments } = schema;

export interface MySummaryRequest extends Learner {
  asOf: Date;
  months: number;
  recent: number;
}

export interface MySummary {
  courses: { total: number; notStarted: number; inProgress: number; completed: number };
  timeSpentSeconds: number;
  /** Oldest first, the month of `asOf` last. */
  months: { month: string; completed: number }[];
  recent: RecentlyIn[];
}

interface RecentlyIn {
  courseId: string;
  title: string;
  state: 'in_progress' | 'completed';
  progress: number;
  lastActivityAt: Date;
}

// One statement, so every figure is of the same moment. The course's own attempt already holds
// the time and progress of its items.
const mine = (db: Database, learner: Learner) =>
  db
    .select({
      courseId: courses.id,
      title: courses.title,
      completedAt: enrolments.completedAt,
      progress: attempts.progress,
      timeSpentSeconds: attempts.timeSpentSeconds,
      lastActivityAt: attempts.lastActivityAt,
    })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .leftJoin(attempts, currentAttempt)
    .where(visibleTo(learner));

type Row = Awaited<ReturnType<typeof mine>>[number];

const monthOf = (at: Date): string => at.toISOString().slice(0, 'YYYY-MM'.length);

function monthsOf(rows: readonly Row[], { asOf, months }: MySummaryRequest): MySummary['months'] {
  const finished = rows.flatMap(({ completedAt }) => (completedAt ? [monthOf(completedAt)] : []));
  return Array.from({ length: months }, (_unused, index) => {
    const back = months - 1 - index;
    const month = monthOf(new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() - back)));
    return { month, completed: finished.filter((each) => each === month).length };
  });
}

/** Nothing for a course not started. One completed without being opened was last seen then. */
function recentlyIn(row: Row): RecentlyIn[] {
  const { courseId, title, completedAt } = row;
  const lastActivityAt = row.lastActivityAt ?? completedAt;
  if (!lastActivityAt) {
    return [];
  }
  return [
    {
      courseId,
      title,
      state: completedAt ? 'completed' : 'in_progress',
      progress: completedAt ? 1 : (row.progress ?? 0),
      lastActivityAt,
    },
  ];
}

// Courses of the same moment go by id, so the same ones are listed every time.
const latestFirst = (a: RecentlyIn, b: RecentlyIn): number =>
  b.lastActivityAt.getTime() - a.lastActivityAt.getTime() || (a.courseId < b.courseId ? -1 : 1);

/** What a person's own courses add up to: the courses `listMyCourses` lists. */
export async function readMySummary(db: Database, request: MySummaryRequest): Promise<MySummary> {
  const rows = await mine(db, request);
  const completed = rows.filter((row) => row.completedAt).length;
  const inProgress = rows.filter((row) => !row.completedAt && row.lastActivityAt).length;
  return {
    courses: {
      total: rows.length,
      notStarted: rows.length - completed - inProgress,
      inProgress,
      completed,
    },
    timeSpentSeconds: rows.reduce((sum, row) => sum + (row.timeSpentSeconds ?? 0), 0),
    months: monthsOf(rows, request),
    recent: rows.flatMap(recentlyIn).sort(latestFirst).slice(0, request.recent),
  };
}
