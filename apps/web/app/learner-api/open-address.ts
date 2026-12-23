import type { LaunchResponse } from '@open-lms/contracts';
import { z } from 'zod';
import { coursePath, itemPath, MY_COURSES_PATH } from '../(learner)/_ui/routes';
import type { ApiResult } from '../_api/call';

export const OPEN_FAILED = 'open=failed';

/**
 * Where the new tab goes after "Open the page" launched a course, or one item of it: the page it
 * links to. Anything else lands on its own page here, which says what happened.
 */
export function openAddress(
  courseId: string,
  result: ApiResult<LaunchResponse>,
  itemId?: string,
): string {
  if (![courseId, itemId ?? courseId].every((id) => z.guid().safeParse(id).success)) {
    return MY_COURSES_PATH;
  }
  const page = itemId === undefined ? coursePath(courseId) : itemPath(courseId, itemId);
  if (!result.ok) {
    return `${page}?${OPEN_FAILED}`;
  }
  const { content } = result.data;
  return content.kind === 'link' ? content.url : page;
}
