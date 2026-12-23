import type { CourseModules } from '../../../../_api/course-shape';
import { readModulesAction } from '../_actions/actions';

/** What a course is made of now, or null when that cannot be told. */
export const readStored = async (courseId: string): Promise<CourseModules | null> => {
  const answer = await readModulesAction(courseId).catch(() => null);
  return answer?.kind === 'modules' ? answer.modules : null;
};
