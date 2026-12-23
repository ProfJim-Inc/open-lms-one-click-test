import 'server-only';
import { CourseProgressQuery } from '@open-lms/contracts';
import { fetchCourseLearners } from '../../../../_api/courses';
import { problemOf, type ListProblem } from '../../../_list/problem';
import { toRow, type LearnerRow } from './model';

export const LEARNERS_PAGE_SIZE = 50;

export type LearnersView =
  | { kind: 'learners'; rows: LearnerRow[]; after: string | null; next: string | null }
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

function cursorOf(raw: unknown): string | null {
  const cursor = CourseProgressQuery.shape.cursor.safeParse(raw);
  return cursor.success ? (cursor.data ?? null) : null;
}

const queryOf = (after: string | null): string =>
  new URLSearchParams({
    limit: String(LEARNERS_PAGE_SIZE),
    ...(after === null ? {} : { cursor: after }),
  }).toString();

/** One page of a course's learners. A page link the API no longer accepts gives the first page. */
export async function loadLearners(courseId: string, rawAfter: unknown): Promise<LearnersView> {
  const after = cursorOf(rawAfter);
  const answer = await fetchCourseLearners(courseId, queryOf(after));
  if (answer.ok) {
    const { items, nextCursor } = answer.data;
    return { kind: 'learners', rows: items.map(toRow), after, next: nextCursor };
  }
  if (answer.kind === 'invalid' && after !== null) {
    return loadLearners(courseId, undefined);
  }
  return answer.kind === 'not_found'
    ? { kind: 'missing' }
    : { kind: 'problem', problem: problemOf(answer) };
}
