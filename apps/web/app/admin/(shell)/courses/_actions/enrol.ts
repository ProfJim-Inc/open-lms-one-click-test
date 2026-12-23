import 'server-only';
import { CourseParams, EnrolmentParams, PeopleQuery, type Person } from '@open-lms/contracts';
import { z } from 'zod';
import type { ApiFailure } from '../../../../_api/admin-call';
import { enrolPerson, removeEnrolment } from '../../../../_api/courses';
import { fetchPeople } from '../../../../_api/people';
import { ROUND_SIZE, type Enrolled, type EnrolOutcome } from '../_enrol/rounds';
import { failureOf, type Failure } from './outcome';

/** A person to choose from. `canEnrol` is false for a deactivated one: the API would refuse. */
export interface Candidate {
  id: string;
  name: string;
  email: string;
  canEnrol: boolean;
}

export type SearchResult = { kind: 'people'; people: Candidate[]; next: string | null } | Failure;
/** `kept`: an enrolment rule or a learning path covers the person, so they are still enrolled. */
export type RemoveResult = { kind: 'done' } | { kind: 'kept' } | Failure;

const SEARCH_PAGE = '25';
const BROKEN = { kind: 'failed', requestId: null } as const;
const Round = z.array(z.guid()).min(1).max(ROUND_SIZE);
const Search = z.strictObject({ q: PeopleQuery.shape.q, after: PeopleQuery.shape.cursor });

const toCandidate = (person: Person): Candidate => ({
  id: person.id,
  name: person.displayName ?? person.email,
  email: person.email,
  canEnrol: person.status !== 'deactivated',
});

/** One page of people to choose from. */
export async function searchPeople(input: unknown): Promise<SearchResult> {
  const search = Search.safeParse(input);
  if (!search.success) {
    return BROKEN;
  }
  const { q, after } = search.data;
  const query = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(after ? { cursor: after } : {}),
    limit: SEARCH_PAGE,
  });
  const answer = await fetchPeople(query.toString());
  return answer.ok
    ? { kind: 'people', people: answer.data.items.map(toCandidate), next: answer.data.nextCursor }
    : failureOf(answer);
}

function outcomeOf(failure: ApiFailure): EnrolOutcome {
  const { kind } = failureOf(failure);
  // A deactivated person, or now and then a change that gave way to another one.
  return kind === 'conflict' ? 'deactivated' : kind;
}

/**
 * Enrols up to one round of people at once, one answer each. A round is safe to send again:
 * enrolling a person who is already enrolled changes nothing.
 */
export async function enrolRound(courseId: unknown, userIds: unknown): Promise<Enrolled[]> {
  const course = CourseParams.safeParse({ courseId });
  const round = Round.safeParse(userIds);
  if (!course.success || !round.success) {
    return [];
  }
  return Promise.all(
    round.data.map(async (userId): Promise<Enrolled> => {
      const answer = await enrolPerson(course.data.courseId, userId);
      return { userId, outcome: answer.ok ? 'enrolled' : outcomeOf(answer) };
    }),
  );
}

/** Takes the course away from one person. */
export async function removeLearner(courseId: unknown, userId: unknown): Promise<RemoveResult> {
  const params = EnrolmentParams.safeParse({ courseId, userId });
  if (!params.success) {
    return BROKEN;
  }
  const answer = await removeEnrolment(params.data.courseId, params.data.userId);
  if (answer.ok) {
    return { kind: answer.data.removedAt === null ? 'kept' : 'done' };
  }
  return failureOf(answer);
}
