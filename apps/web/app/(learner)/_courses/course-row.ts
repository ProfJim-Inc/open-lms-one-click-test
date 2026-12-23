import type { MyCourse, MyCourseKind } from '../../_api/my-course';
import { coursePath } from '../_ui/routes';

export type CourseState = MyCourse['state'];

export interface CourseRow {
  key: string;
  title: string;
  /** Null once the course is taken offline: it is listed because it was completed. */
  href: string | null;
  /** Null for a course completed before it had content. */
  kind: string | null;
  duration: string | null;
  state: CourseState;
  /** How far, 0 to 100, while in progress. */
  percent: number | null;
  completedAt: string | null;
}

export const KIND_LABEL: Readonly<Record<MyCourseKind, string>> = {
  link: 'Web page',
  video: 'Video',
  coach: 'Coach',
  roleplay: 'Roleplay',
  lti: 'Outside tool',
  scorm: 'Interactive course',
  cmi5: 'Interactive course',
  // A type newer than this page: it says no more than it knows.
  other: 'Course',
};

/** The same, for one item of a course made of several. */
export const ITEM_KIND_LABEL: Readonly<Record<MyCourseKind, string>> = {
  ...KIND_LABEL,
  scorm: 'Interactive lesson',
  cmi5: 'Interactive lesson',
  other: 'Item',
};

const MINUTE = 60;
const FULL = 100;

/** A length as "20 s", "12 min" or "1 h 30 min"; null when the author typed none. */
export function durationText(seconds: number | null): string | null {
  if (seconds === null || seconds <= 0) {
    return null;
  }
  if (seconds < MINUTE) {
    return `${seconds} s`;
  }
  const minutes = Math.round(seconds / MINUTE);
  const hours = Math.floor(minutes / MINUTE);
  const rest = minutes % MINUTE;
  const parts = [hours > 0 ? `${hours} h` : null, rest > 0 ? `${rest} min` : null];
  return parts.filter(Boolean).join(' ');
}

/** The server's 0 to 1 as a whole percent, rounded down so 100 only shows when it is all done. */
export function percentOf(progress: number): number {
  return Math.min(FULL, Math.max(0, Math.floor(progress * FULL)));
}

function kindOf({ course, itemCounts }: MyCourse): string | null {
  if (itemCounts !== undefined) {
    return itemCounts.total === 1 ? '1 item' : `${itemCounts.total} items`;
  }
  return course.kind === null ? null : KIND_LABEL[course.kind];
}

// The state is the server's word; the page only adds how far, or when.
function stateOf(item: MyCourse): Pick<CourseRow, 'state' | 'percent' | 'completedAt'> {
  const { state } = item;
  const started = state === 'in_progress';
  return {
    state,
    percent: started ? percentOf(item.attempt?.progress ?? 0) : null,
    completedAt: started ? null : (item.completedAt ?? item.attempt?.completedAt ?? null),
  };
}

/** One enrolment as a row of "My courses". Every figure is the server's. */
export function toCourseRow(item: MyCourse): CourseRow {
  return {
    key: item.enrolmentId,
    title: item.course.title,
    href: item.available ? coursePath(item.course.id) : null,
    kind: kindOf(item),
    duration: durationText(item.course.durationSeconds),
    ...stateOf(item),
  };
}
