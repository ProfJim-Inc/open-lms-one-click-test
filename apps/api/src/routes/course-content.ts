import { type CourseContentInput, type UpdateCourseBody } from '@open-lms/contracts';
import { findLtiTool, type CourseContentValues, type CourseRow, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { type LtiContext } from '../lti/context.js';
import { toContentValues } from './course-shapes.js';

export const noSuchTool = (): ApiError =>
  new ApiError('validation_failed', 'There is no such LTI tool', [
    { path: 'content.toolId', message: 'Choose a registered LTI tool' },
  ]);

// An LTI launch hands over a signed token, so it goes to an https address like the tool's own. A
// course without one takes the tool's, which may date from when http was allowed.
export async function valuesOf(
  db: () => Database,
  principal: { organisationId: string },
  content: CourseContentInput,
  lti: () => LtiContext,
): Promise<CourseContentValues> {
  if (content.kind === 'lti') {
    const url =
      content.url ??
      (await findLtiTool(db(), principal.organisationId, content.toolId))?.targetLinkUri;
    if (url && new URL(url).protocol === 'http:' && !lti().settings.allowHttpTools) {
      throw new ApiError('validation_failed', 'An LTI course opens over https', [
        content.url
          ? { path: 'content.url', message: 'Give an https address' }
          : { path: 'content.toolId', message: 'This tool has an http address; change it first' },
      ]);
    }
  }
  return toContentValues(content);
}

/** The fields that were sent, less the content. An empty text takes the field away. */
export const changesOf = ({ category, description, title, thumbnailUrl }: UpdateCourseBody) => ({
  ...(title === undefined ? {} : { title }),
  ...(description === undefined ? {} : { description: description || null }),
  ...(category === undefined ? {} : { category: category || null }),
  ...(thumbnailUrl === undefined ? {} : { thumbnailUrl }),
});

// Whether it has one now, not the address: where an author keeps pictures is not for the logs.
export function logThumbnail(log: Log, course: CourseRow): void {
  const set = course.thumbnailUrl !== null;
  log({ level: 'info', msg: 'course thumbnail changed', courseId: course.id, set });
}
