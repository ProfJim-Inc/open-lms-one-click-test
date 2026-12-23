// The learner's own learning paths, answered the way the real API answers them.
import type { MyPath, MyPathDetail, MyPaths } from '@open-lms/contracts';
import type { Answer } from './learning.ts';
import type { MockPath } from './my-paths-data.ts';
import type { Session } from './sessions.ts';

const NOT_FOUND: Answer = { ok: false, failure: { status: 404, code: 'not_found' } };
const BROKEN: Answer = { ok: false, failure: { status: 500, code: 'internal' } };

/** Only published courses count: a learner cannot open the others. */
const coursesOf = ({ enrolments }: Session, { courseIds }: MockPath): MyPathDetail['courses'] =>
  courseIds.flatMap((id) => {
    const found = enrolments.find(({ course, removed }) => course.id === id && !removed);
    return found?.course.published
      ? [{ id, title: found.course.title, completedAt: found.completedAt }]
      : [];
  });

function detailOf(session: Session, path: MockPath): MyPathDetail {
  const { courseIds: _courseIds, ...rest } = path;
  const courses = coursesOf(session, path);
  const next = courses.find(({ completedAt }) => completedAt === null);
  const completions = courses.flatMap(({ completedAt }) => completedAt ?? []);
  const isDone = courses.length > 0 && next === undefined;
  return {
    ...rest,
    overdue: path.dueAt !== null && Date.parse(path.dueAt) < Date.now() && next !== undefined,
    completedCourses: completions.length,
    totalCourses: courses.length,
    completedAt: isDone ? (completions.sort().at(-1) ?? null) : null,
    nextCourse: next ? { id: next.id, title: next.title } : null,
    courses,
  };
}

function summaryOf(session: Session, path: MockPath): MyPath {
  const { courses: _courses, ...summary } = detailOf(session, path);
  return summary;
}

/** A path without a published course is hidden from its learners. */
const isShown = (session: Session, path: MockPath): boolean => coursesOf(session, path).length > 0;

/** The caller's paths, soonest due first and those without a date last. */
export function listPaths(session: Session): Answer {
  if (session.pathsDown) {
    return BROKEN;
  }
  const soonest = [...session.paths].sort((one, other) =>
    (one.dueAt ?? '9999').localeCompare(other.dueAt ?? '9999'),
  );
  const body: MyPaths = {
    items: soonest.filter((path) => isShown(session, path)).map((path) => summaryOf(session, path)),
    nextCursor: null,
  };
  return { ok: true, body };
}

export function readPath(session: Session, id: string): Answer {
  const path = session.paths.find((candidate) => candidate.id === id);
  if (session.pathsDown) {
    return BROKEN;
  }
  return path && isShown(session, path) ? { ok: true, body: detailOf(session, path) } : NOT_FOUND;
}
