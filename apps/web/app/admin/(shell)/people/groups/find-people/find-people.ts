import 'server-only';
import { PeopleQuery, type Person } from '@open-lms/contracts';
import type { ApiFailure } from '../../../../../_api/admin-call';
import { fetchPeople } from '../../../../../_api/people';
import type { DataRefusal } from '../../../../_guard/admin-data';
import { searchApiQuery } from '../../../../_list/search-state';
import { FIND_PAGE_SIZE, type FindProblem, type FindResult, type PersonPick } from '../_group/find';

const REASONS: Readonly<Partial<Record<ApiFailure['kind'], FindProblem>>> = {
  forbidden: 'not_allowed',
  signed_out: 'signed_out',
  account: 'signed_out',
  unavailable: 'unreachable',
};

const problem = (reason: FindProblem): FindResult => ({ kind: 'problem', reason });
const toPick = ({ id, displayName, email, status }: Person): PersonPick => ({
  id,
  name: displayName,
  email,
  status,
});

/** What to ask the API, or why it would refuse that. */
function queryOf(params: URLSearchParams): { query: string } | { refused: FindProblem } {
  const text = params.get('q')?.trim() ?? '';
  const q = PeopleQuery.shape.q.safeParse(text === '' ? undefined : text);
  if (!q.success) {
    return { refused: 'too_long' };
  }
  const cursor = PeopleQuery.shape.cursor.safeParse(params.get('after') ?? undefined);
  if (!cursor.success) {
    return { refused: 'failed' };
  }
  const state = { q: q.data ?? null, after: cursor.data ?? null };
  return { query: searchApiQuery(state, FIND_PAGE_SIZE) };
}

/** One short page of people for the add picker; an empty search lists everyone. */
export async function findPeople(params: URLSearchParams): Promise<FindResult> {
  const asked = queryOf(params);
  if ('refused' in asked) {
    return problem(asked.refused);
  }
  const answer = await fetchPeople(asked.query);
  return answer.ok
    ? { kind: 'found', people: answer.data.items.map(toPick), next: answer.data.nextCursor }
    : problem(REASONS[answer.kind] ?? 'failed');
}

const NOT_READ: Readonly<Partial<Record<DataRefusal['kind'], FindProblem>>> = {
  signed_out: 'signed_out',
  page_refused: 'not_allowed',
  no_admin_access: 'not_allowed',
  admin_needs_code: 'not_allowed',
  school_admin_needs_code: 'not_allowed',
  unreachable: 'unreachable',
};

/** Why nothing was asked: the page's own check did not let this person through. */
export const notRead = ({ kind }: DataRefusal): FindResult => problem(NOT_READ[kind] ?? 'failed');
