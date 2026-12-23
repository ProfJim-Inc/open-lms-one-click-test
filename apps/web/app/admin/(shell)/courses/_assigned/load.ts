import 'server-only';
import type { EnrolmentRule } from '@open-lms/contracts';
import { fetchRules } from '../../../../_api/enrolment-rules';
import { problemOf, type ListProblem } from '../../../_list/problem';
import { toAssignedRow, type AssignedRow } from './model';

export type AssignedView =
  /** Newest first. `more` says the course has even more of them than are read here. */
  | { kind: 'assigned'; rows: AssignedRow[]; more: boolean }
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

const PAGE_SIZE = 100;
/** A group or team has a course once, so 5,000 is out of reach. It only stops an endless loop. */
const MAX_PAGES = 50;

const queryOf = (cursor: string | null): string =>
  new URLSearchParams({
    limit: String(PAGE_SIZE),
    ...(cursor === null ? {} : { cursor }),
  }).toString();

/** The groups and teams that get a course, or the reason they cannot be shown. */
export async function loadAssigned(courseId: string): Promise<AssignedView> {
  const rules: EnrolmentRule[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const answer = await fetchRules(courseId, queryOf(cursor));
    if (!answer.ok) {
      return answer.kind === 'not_found'
        ? { kind: 'missing' }
        : { kind: 'problem', problem: problemOf(answer) };
    }
    rules.push(...answer.data.items);
    cursor = answer.data.nextCursor;
    if (cursor === null) {
      break;
    }
  }
  return { kind: 'assigned', rows: rules.map(toAssignedRow).reverse(), more: cursor !== null };
}
