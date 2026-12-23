import 'server-only';
import type { ListedPerson, PersonStatus } from '@open-lms/contracts';
import { fetchPeople } from '../../../../_api/people';
import { onlyTheCursor, problemOf, type ListProblem } from '../../../_list/problem';
import { inviteLine, type InviteLine } from '../_invite/invited-when';
import { canChangeInvite, type Viewer } from '../_person/rules';
import { lastActiveDay } from './last-active';
import { toApiQuery, type ListState } from './list-state';

/** What the list draws for one person. Nothing else about them is sent to the browser. */
export interface PersonRow {
  id: string;
  name: string | null;
  email: string;
  status: PersonStatus;
  roles: string[];
  /**
   * Still to sign in for the first time, and the viewer may change them: an invite can be sent
   * to them, sent again or cancelled from their row.
   */
  invitable: boolean;
  /** What to say of the invite they hold; null for everyone who holds none. */
  invite: InviteLine | null;
  /** The names of the first few teams they are in, and how many more there are. */
  teams: { names: string[]; more: number };
  /** Null when the viewer may not see how this person is doing. */
  learning: Learning | null;
}

export interface Learning {
  given: number;
  done: number;
  /** When they last learned, with its day on the server's clock; null for never. */
  lastActive: { at: string; day: string } | null;
}

export type { ListProblem } from '../../../_list/problem';
export { problemOf } from '../../../_list/problem';

export type ListView =
  | {
      kind: 'people';
      state: ListState;
      people: PersonRow[];
      next: string | null;
      /** The address named a page the API no longer accepts, so this is the first page. */
      recovered: boolean;
    }
  | { kind: 'problem'; state: ListState; problem: ListProblem };

const teamsOf = ({ items, total }: ListedPerson['teams']): PersonRow['teams'] => ({
  names: items.map(({ name }) => name),
  more: Math.max(0, total - items.length),
});

function learningOf(learning: ListedPerson['learning'], now: Date): Learning | null {
  if (learning === null) {
    return null;
  }
  const { given, done, lastActiveAt: at } = learning;
  const lastActive = at === null ? null : { at, day: lastActiveDay(at, now, 'utc') };
  return { given, done, lastActive };
}

const toRow = (person: ListedPerson, viewer: Viewer, now: Date): PersonRow => ({
  id: person.id,
  name: person.displayName,
  email: person.email,
  status: person.status,
  roles: person.roles.map((held) => held.role),
  invitable: canChangeInvite(viewer, person),
  invite: person.invite && inviteLine(person.invite, now),
  teams: teamsOf(person.teams),
  learning: learningOf(person.learning, now),
});

async function load(state: ListState, viewer: Viewer, recovered: boolean): Promise<ListView> {
  const answer = await fetchPeople(toApiQuery(state));
  if (answer.ok) {
    const { items, nextCursor } = answer.data;
    // One moment for the whole page, so every "3 days ago" on it is counted from the same now.
    const now = new Date();
    const people = items.map((person) => toRow(person, viewer, now));
    return { kind: 'people', state, people, next: nextCursor, recovered };
  }
  // A page link can go stale (a person was renamed or removed). The first page never does.
  return onlyTheCursor(answer, state.after)
    ? load({ ...state, after: null }, viewer, true)
    : { kind: 'problem', state, problem: problemOf(answer) };
}

/**
 * One page of people for the state in the address, or the reason there is none. `viewer` is who
 * is looking, from `/me`: it decides whose invite they are offered to change.
 */
export const loadList = (state: ListState, viewer: Viewer): Promise<ListView> =>
  load(state, viewer, false);
