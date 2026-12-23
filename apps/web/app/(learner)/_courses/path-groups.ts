import type { MyCourse } from '../../_api/my-course';
import type { LearnerPath } from '../_learning/paths';
import { coursePath } from '../_ui/routes';
import { toCourseRow, type CourseRow } from './course-row';

export interface PathDue {
  at: string;
  overdue: boolean;
}

/** One course of a path. `row` says how far it is; null while that part of the list is not read. */
export interface PathStep {
  id: string;
  /** Its number in the path, from 1; null while the courses before it are not known. */
  place: number | null;
  title: string;
  href: string;
  completedAt: string | null;
  row: CourseRow | null;
}

export interface PathGroup {
  id: string;
  title: string;
  isDone: boolean;
  done: number;
  total: number;
  due: PathDue | null;
  /** False when some of its courses could not be read, so `steps` lacks them. */
  isWhole: boolean;
  /** What is left, the next one first; everything once the path is done. */
  steps: PathStep[];
}

export interface Grouped {
  groups: PathGroup[];
  /** The rows no group shows. */
  singles: CourseRow[];
}

function groupOf(path: LearnerPath, rows: ReadonlyMap<string, CourseRow>): PathGroup {
  const { id, title, completedAt, completedCourses, totalCourses, dueAt, overdue } = path;
  const isDone = completedAt !== null;
  const isWhole = path.courses.length === totalCourses;
  const steps = path.courses.map((course, index) => ({
    ...course,
    place: isWhole ? index + 1 : null,
    href: coursePath(course.id),
    row: rows.get(course.id) ?? null,
  }));
  return {
    id,
    title,
    isDone,
    done: completedCourses,
    total: totalCourses,
    due: dueAt === null ? null : { at: dueAt, overdue },
    isWhole,
    steps: isDone ? steps : steps.filter((step) => step.completedAt === null),
  };
}

/** The courses by path, in the order to take them, and those that are in no path. */
export function groupCourses(
  items: readonly MyCourse[],
  paths: readonly LearnerPath[] | null | undefined,
): Grouped {
  const rows = new Map(items.map((item) => [item.course.id, toCourseRow(item)]));
  const groups = (paths ?? []).map((path) => groupOf(path, rows));
  const shown = new Set(groups.flatMap(({ steps }) => steps.map((step) => step.id)));
  return {
    groups,
    singles: [...rows].filter(([courseId]) => !shown.has(courseId)).map(([, row]) => row),
  };
}

/** When the course has to be done: the soonest date of the paths that hold it. */
export const dueOfRow = (groups: readonly PathGroup[], row: CourseRow): PathDue | undefined =>
  groups
    .filter((group) => group.steps.some((step) => step.row?.key === row.key))
    .flatMap(({ isDone, due }) => (isDone || due === null ? [] : [due]))
    .sort((one, other) => one.at.localeCompare(other.at))[0];
