import type { MyCourse, MyCourseList } from '../../_api/my-course';
import { progressOf, type Course } from './model';
import { SAMPLE_COURSES } from './sample-courses';

const STARTED = '2026-12-01T09:00:00.000Z';

function stateOf(course: Course): MyCourse['state'] {
  if (course.finishedOn !== null) {
    return 'completed';
  }
  return progressOf(course).done === 0 ? 'not_started' : 'in_progress';
}

/** The sample courses in the shape the API answers with, so one list draws both. */
function toMyCourse(course: Course): MyCourse {
  const state = stateOf(course);
  const completedAt = course.finishedOn;
  const { id, title, summary } = course;
  return {
    enrolmentId: id,
    enrolledAt: STARTED,
    completedAt,
    state,
    available: true,
    course: {
      id,
      title,
      description: summary,
      kind: null,
      durationSeconds: null,
      linkHost: null,
      completion: null,
    },
    attempt: {
      attemptId: id,
      progress: progressOf(course).percent / 100,
      timeSpentSeconds: 0,
      startedAt: STARTED,
      lastActivityAt: STARTED,
      completedAt,
    },
  };
}

export const SAMPLE_COURSE_LIST: MyCourseList = {
  items: SAMPLE_COURSES.map(toMyCourse),
  nextCursor: null,
};

export const SAMPLE_DUE: Readonly<Record<string, string>> = Object.fromEntries(
  SAMPLE_COURSES.flatMap(({ id, due }) => (due === null ? [] : [[id, due]])),
);
