import type { MyCourse } from '../../_api/my-course';
import { toCourseRow, type CourseRow } from '../_courses/course-row';
import { upskillPath } from '../_ui/routes';
import type { CourseCard } from './model';

const FIRST: Readonly<Record<CourseRow['state'], number>> = {
  in_progress: 0,
  not_started: 1,
  completed: 2,
};
const ALL_DONE = 100;

function percentOf({ state, percent }: CourseRow): number | null {
  if (state === 'not_started') {
    return null;
  }
  return state === 'completed' ? ALL_DONE : (percent ?? 0);
}

/** Also true when they have no cards, because each was taken offline once it was finished. */
export const isAllFinished = (courses: readonly MyCourse[]): boolean =>
  courses.length > 0 && courses.every(({ state }) => state === 'completed');

/** The person's courses as cards: the started ones first, the finished ones last. */
export function courseCards(courses: readonly MyCourse[]): CourseCard[] {
  return courses
    .filter(({ available }) => available)
    .map((course) => ({ row: toCourseRow(course), href: upskillPath(course.course.id) }))
    .sort((a, b) => FIRST[a.row.state] - FIRST[b.row.state])
    .map(({ row, href }) => ({
      id: row.key,
      title: row.title,
      state: row.state,
      percent: percentOf(row),
      href,
    }));
}
