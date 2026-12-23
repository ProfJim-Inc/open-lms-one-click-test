import 'server-only';
import type { Assignment } from '@open-lms/contracts';
import { fetchAssignments } from '../../../../../_api/learning-paths';
import { problemOf, type ListProblem } from '../../../../_list/problem';

export type AssignmentsView =
  /** Newest first. `more` says there are even more than are read here. */
  | { kind: 'assigned'; assignments: Assignment[]; more: boolean }
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

const PAGE_SIZE = '100';
/** People can be given a path one by one, so there can be many. The page shows a few at first. */
const MAX_PAGES = 10;

/** Who a path is given to, or the reason that cannot be shown. */
export async function loadAssignments(pathId: string): Promise<AssignmentsView> {
  const assignments: Assignment[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = new URLSearchParams({ limit: PAGE_SIZE, ...(cursor === null ? {} : { cursor }) });
    const answer = await fetchAssignments(pathId, query.toString());
    if (!answer.ok) {
      return answer.kind === 'not_found'
        ? { kind: 'missing' }
        : { kind: 'problem', problem: problemOf(answer) };
    }
    assignments.push(...answer.data.items);
    cursor = answer.data.nextCursor;
    if (cursor === null) {
      break;
    }
  }
  return { kind: 'assigned', assignments, more: cursor !== null };
}
