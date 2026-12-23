import type { MyCourse, MyCourseKind } from '../../_api/my-course';
import type { MyOutline } from '../../_api/my-outline';
import { durationText, ITEM_KIND_LABEL, type CourseState } from '../_courses/course-row';
import { itemsOf } from '../_course/outline-model';
import { coursePath, itemPath } from '../_ui/routes';
import type { Upskill, UpskillItem } from './model';

type Group = 'courses' | 'coaches' | 'roleplays';
interface Held {
  id: string;
  title: string;
  kind: MyCourseKind | null;
  durationSeconds: number | null;
  state: CourseState;
}

const ACTION: Readonly<Record<CourseState, UpskillItem['action']>> = {
  not_started: undefined,
  in_progress: 'Continue',
  completed: 'Open',
};

function groupOf(kind: Held['kind']): Group {
  if (kind === 'coach') {
    return 'coaches';
  }
  return kind === 'roleplay' ? 'roleplays' : 'courses';
}

function toItem(held: Held, href: string): UpskillItem {
  const { id, title, kind, durationSeconds, state } = held;
  const facts = [
    kind === null ? null : ITEM_KIND_LABEL[kind],
    durationText(durationSeconds),
    state === 'completed' ? 'Completed' : null,
  ];
  return {
    id,
    title,
    text: facts.filter(Boolean).join(' · ') || null,
    href,
    action: ACTION[state],
  };
}

/** What a course holds, by kind. One that was never divided holds only itself. */
export function upskillOf({ course, state }: MyCourse, outline: MyOutline | null): Upskill {
  const itself = { held: { ...course, state }, href: coursePath(course.id) };
  const all =
    outline === null
      ? [itself]
      : itemsOf(outline).map((held) => ({ held, href: itemPath(course.id, held.id) }));
  const inGroup = (group: Group): UpskillItem[] =>
    all
      .filter(({ held }) => groupOf(held.kind) === group)
      .map(({ held, href }) => toItem(held, href));
  return {
    id: course.id,
    title: course.title,
    courses: inGroup('courses'),
    coaches: inGroup('coaches'),
    roleplays: inGroup('roleplays'),
    // The LMS has no assessments of its own yet.
    assessments: [],
  };
}
