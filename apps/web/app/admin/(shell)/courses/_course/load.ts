import 'server-only';
import { CourseParams } from '@open-lms/contracts';
import type { Course } from '../../../../_api/course-shape';
import { loadCourse } from '../../../../_api/courses';
import { problemOf, type ListProblem } from '../../../_list/problem';

export type CourseView =
  | { kind: 'course'; course: Course }
  /** No such course: deleted, never there, or an address that is not a course's. */
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

/** One course for the id in the address, or the reason there is none. */
export async function loadCourseView(rawId: unknown): Promise<CourseView> {
  const params = CourseParams.safeParse({ courseId: rawId });
  if (!params.success) {
    return { kind: 'missing' };
  }
  const answer = await loadCourse(params.data.courseId);
  if (answer.ok) {
    return { kind: 'course', course: answer.data };
  }
  return answer.kind === 'not_found'
    ? { kind: 'missing' }
    : { kind: 'problem', problem: problemOf(answer) };
}
