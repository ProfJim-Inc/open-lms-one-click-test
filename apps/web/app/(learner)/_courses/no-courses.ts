import type { MyCourseList } from '../../_api/my-course';

/** True when the whole page is the small "No courses yet" card. */
export const hasNoCourses = (first: MyCourseList): boolean => first.items.length === 0;
