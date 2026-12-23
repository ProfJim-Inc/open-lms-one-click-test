import type { LearnerPath } from '../app/(learner)/_learning/paths';

const MADE = '2026-11-16T09:00:00.000Z';

/** One of the learner's own paths, with a course per title. The first `done` are completed. */
export function aLearnerPath(
  title: string,
  courses: readonly { id: string; title: string }[],
  { done = 0, ...changes }: Partial<LearnerPath> & { done?: number } = {},
): LearnerPath {
  return {
    id: title,
    title,
    dueAt: null,
    overdue: false,
    completedCourses: done,
    totalCourses: courses.length,
    completedAt: done === courses.length ? MADE : null,
    courses: courses.map((course, index) => ({
      ...course,
      completedAt: index < done ? MADE : null,
    })),
    ...changes,
  };
}
