export const MY_COURSES_PATH = '/courses';
export const MY_COURSES_TITLE = 'My courses';
export const SETTINGS_PATH = '/settings';
export const SETTINGS_TITLE = 'Settings';
export const MAIN_ID = 'learner-main';

export const coursePath = (courseId: string): string => `${MY_COURSES_PATH}/${courseId}`;

/** Everything in a course by type. The cards of the home open it. */
export const upskillPath = (courseId: string): string => `${coursePath(courseId)}/upskill`;

/** One item of a course made of several. */
export const itemPath = (courseId: string, itemId: string): string =>
  `${coursePath(courseId)}/items/${itemId}`;
