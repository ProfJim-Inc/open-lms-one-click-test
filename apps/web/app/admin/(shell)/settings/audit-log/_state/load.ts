import 'server-only';
import type { AuditEvent, AuditParty } from '@open-lms/contracts';
import type { ApiFailure } from '../../../../../_api/admin-call';
import { fetchAuditEvents } from '../../../../../_api/audit-events';
import { loadPerson } from '../../../../../_api/people';
import { nameOf } from '../../../people/_copy/people';
import { onlyTheCursor, problemOf, type ListProblem } from '../../../../_list/problem';
import type { UnitNames } from '../_copy/details';
import { DIRECTORY, toApiQuery, type AuditState } from './address';
import { unitNamesOf } from './units';

export type AuditProblem = ListProblem | { kind: 'too_broad' };

/** The names of the people the filters hold, so the fields read as people and not as ids. */
export interface FilterNames {
  who: string | null;
  about: string | null;
}

export type AuditView = { state: AuditState; names: FilterNames } & (
  | {
      kind: 'records';
      records: AuditEvent[];
      units: UnitNames;
      next: string | null;
      recovered: boolean;
    }
  | { kind: 'problem'; problem: AuditProblem }
);

type Answer =
  | {
      kind: 'records';
      state: AuditState;
      records: AuditEvent[];
      next: string | null;
      recovered: boolean;
    }
  | { kind: 'problem'; state: AuditState; problem: AuditProblem };

const problemFor = (failure: ApiFailure): AuditProblem =>
  failure.kind === 'too_broad' ? { kind: 'too_broad' } : problemOf(failure);

async function read(state: AuditState, recovered: boolean): Promise<Answer> {
  const answer = await fetchAuditEvents(toApiQuery(state));
  if (answer.ok) {
    const { items, nextCursor } = answer.data;
    return { kind: 'records', state, records: items, next: nextCursor, recovered };
  }
  return onlyTheCursor(answer, state.after)
    ? read({ ...state, after: null }, true)
    : { kind: 'problem', state, problem: problemFor(answer) };
}

const partiesOf = (answer: Answer): AuditParty[] =>
  answer.kind === 'records'
    ? answer.records.flatMap(({ actor, subject }) => (actor ? [actor, subject] : [subject]))
    : [];

// Someone the directory removed has no page to ask for, but the records still name them.
async function nameFor(id: string | null, answer: Answer): Promise<string | null> {
  if (id === null || id === DIRECTORY) {
    return null;
  }
  const listed = partiesOf(answer).find((party) => party.type === 'person' && party.id === id);
  if (listed?.name) {
    return listed.name;
  }
  const person = await loadPerson(id);
  return person.ok ? nameOf({ name: person.data.displayName, email: person.data.email }) : null;
}

/** One page of the log for the state in the address, or the reason there is none. */
export async function loadAudit(asked: AuditState): Promise<AuditView> {
  const answer = await read(asked, false);
  const [who, about, units] = await Promise.all([
    nameFor(asked.who, answer),
    nameFor(asked.about, answer),
    unitNamesOf(answer.kind === 'records' ? answer.records : []),
  ]);
  const names = { who, about };
  return answer.kind === 'records' ? { ...answer, units, names } : { ...answer, names };
}
