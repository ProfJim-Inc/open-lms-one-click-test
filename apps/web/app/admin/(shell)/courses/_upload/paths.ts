import { coursePath } from '../_course/model';

/** The page that uploads a course's video, or replaces it. */
export const videoPath = (courseId: string): string => `${coursePath(courseId)}/video`;
