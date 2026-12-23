import { ADD_PATH } from '../_list/list-state';
import { stepPath } from '../_new/steps';

export const TOOL_COURSE_PATH = `${ADD_PATH}/tool`;

/** The page that makes a course from a tool, with that tool chosen already. */
export const toolCoursePath = (toolId: string): string =>
  `${TOOL_COURSE_PATH}?tool=${encodeURIComponent(toolId)}`;

/** The same page, reached from a new course that has its name already. */
export const TOOL_INSTEAD_PATH = `${TOOL_COURSE_PATH}?from=new`;

export const backTo = (isFromNew: boolean): string | null =>
  isFromNew ? stepPath('content') : null;
