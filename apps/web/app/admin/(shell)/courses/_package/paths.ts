import { coursePath } from '../_course/model';

/** The page that uploads a course's package, or replaces it. */
export const packagePath = (courseId: string): string => `${coursePath(courseId)}/package`;
