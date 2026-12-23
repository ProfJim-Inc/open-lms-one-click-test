import { coursePath, type CourseCard } from '../_course/model';
import { COURSES_INTRO, COURSES_TITLE, PROGRESS_INTRO, PROGRESS_TITLE } from '../_copy/courses';
import { COURSES_PATH, PROGRESS_PATH } from './list-state';

/** The two places that list courses: to manage them, and to read how people are doing. */
export type AreaName = 'library' | 'progress';

export interface Area {
  base: string;
  title: string;
  intro: string;
  canAdd: boolean;
  hrefOf: (course: CourseCard) => string;
}

/** The report's address. `course` helps the page find the title, which the API lists by search. */
export const reportPath = ({ id, title }: Pick<CourseCard, 'id' | 'title'>): string =>
  `${PROGRESS_PATH}/${encodeURIComponent(id)}?${new URLSearchParams({ course: title.slice(0, 100) })}`;

export const AREAS: Readonly<Record<AreaName, Area>> = {
  library: {
    base: COURSES_PATH,
    title: COURSES_TITLE,
    intro: COURSES_INTRO,
    canAdd: true,
    hrefOf: (course) => coursePath(course.id),
  },
  progress: {
    base: PROGRESS_PATH,
    title: PROGRESS_TITLE,
    intro: PROGRESS_INTRO,
    canAdd: false,
    hrefOf: reportPath,
  },
};
