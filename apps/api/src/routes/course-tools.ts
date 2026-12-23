import { type McpFlag } from '../http/mcp-flag.js';

export const listMyCoursesTool: McpFlag = {
  name: 'list_my_courses',
  description:
    'List my enrolled courses and their IDs. Use nextCursor as cursor to read the next page.',
};

export const courseTool: McpFlag = {
  name: 'get_course',
  description:
    'Get details and completion requirements for one of my courses without launching it. Use a courseId from list_my_courses.',
};
export const progressTool: McpFlag = {
  name: 'get_my_progress',
  description:
    'Count my courses by status, or give a courseId from list_my_courses for one course’s status, attempt and completion date.',
};
