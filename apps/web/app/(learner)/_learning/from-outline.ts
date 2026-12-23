import type { MyItem, MyOutline } from '../../_api/my-outline';
import { durationText, ITEM_KIND_LABEL, percentOf } from '../_courses/course-row';
import { itemPath } from '../_ui/routes';
import type { Course, CourseItem } from './model';

const FULL = 100;

const toItem = (courseId: string, item: MyItem): CourseItem => ({
  id: item.id,
  title: item.title,
  kind: [ITEM_KIND_LABEL[item.kind], durationText(item.durationSeconds)]
    .filter(Boolean)
    .join(' · '),
  done: item.state === 'completed',
  started: item.state === 'in_progress',
  href: itemPath(courseId, item.id),
});

/** A course made of modules, as the API tells it, for the theme's course screen. */
export function toCourse(outline: MyOutline, summary: string | null): Course {
  const { courseId, title, state, completedAt, attempt, modules } = outline;
  return {
    id: courseId,
    title,
    summary,
    due: null,
    certificateAt: null,
    finishedOn: completedAt,
    percent: state === 'completed' ? FULL : percentOf(attempt?.progress ?? 0),
    // Items open in any order, so no module waits for another.
    modules: modules
      .filter(({ items }) => items.length > 0)
      .map(({ id, title: name, items }) => ({
        id,
        title: name ?? title,
        opensAfter: null,
        items: items.map((item) => toItem(courseId, item)),
      })),
  };
}
