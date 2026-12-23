import 'server-only';
import { PersonParams, type Person } from '@open-lms/contracts';
import { loadPerson } from '../../../../_api/people';
import { problemOf, type ListProblem } from '../_list/load';

export type PersonView =
  | { kind: 'person'; person: Person }
  /** No such person: removed, never there, or an address that is not a person's. */
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

/** One person for the id in the address, or the reason there is none. */
export async function loadPersonView(rawId: unknown): Promise<PersonView> {
  const params = PersonParams.safeParse({ id: rawId });
  if (!params.success) {
    return { kind: 'missing' };
  }
  const answer = await loadPerson(params.data.id);
  if (answer.ok) {
    return { kind: 'person', person: answer.data };
  }
  return answer.kind === 'not_found'
    ? { kind: 'missing' }
    : { kind: 'problem', problem: problemOf(answer) };
}
