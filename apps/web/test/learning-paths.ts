import type { LearningPath, PathCourse, PathLearner } from '@open-lms/contracts';

export const PATH_ID = '77777777-7777-4777-8777-000000000001';
export const ASSIGNMENT_ID = '88888888-8888-4888-8888-000000000001';
const MADE = '2026-11-16T09:00:00.000Z';

const courseId = (n: number): string => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;

/** Published courses named "Course 1", "Course 2" and so on. */
export const pathCourses = (...numbers: number[]): PathCourse[] =>
  numbers.map((n) => ({ id: courseId(n), title: `Course ${n}`, published: true }));

export function aPath(courses: PathCourse[] = pathCourses(1, 2, 3)): LearningPath {
  return {
    id: PATH_ID,
    title: 'Selling with confidence',
    description: null,
    courseCount: courses.length,
    courses,
    createdAt: MADE,
    updatedAt: MADE,
  };
}

export function aPathLearner(changes: Partial<PathLearner> = {}): PathLearner {
  return {
    userId: '11111111-1111-4111-8111-111111111106',
    displayName: 'Grace Mbeki',
    email: null,
    assignedAt: MADE,
    dueAt: null,
    overdue: false,
    completedCourses: 1,
    totalCourses: 3,
    completedAt: null,
    ...changes,
  };
}
