import 'server-only';
import { PathParams, type LearningPath } from '@open-lms/contracts';
import { fetchPath } from '../../../../../_api/learning-paths';
import { problemOf, type ListProblem } from '../../../../_list/problem';

export type PathView =
  | { kind: 'path'; path: LearningPath }
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

/** One path for the id in the address, or the reason there is none. */
export async function loadPath(rawId: unknown): Promise<PathView> {
  const params = PathParams.safeParse({ pathId: rawId });
  if (!params.success) {
    return { kind: 'missing' };
  }
  const answer = await fetchPath(params.data.pathId);
  if (answer.ok) {
    return { kind: 'path', path: answer.data };
  }
  return answer.kind === 'not_found'
    ? { kind: 'missing' }
    : { kind: 'problem', problem: problemOf(answer) };
}
