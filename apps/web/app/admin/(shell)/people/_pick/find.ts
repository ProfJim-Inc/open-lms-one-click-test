import 'server-only';
import { PeopleQuery, type Person } from '@open-lms/contracts';
import type { z } from 'zod';
import { fetchPeople } from '../../../../_api/people';

/** Matches on one page of a picker. The next pages reach the rest. */
export const PICK_LIMIT = 20;

/** One page of what a search found. `next` starts the page after it; null on the last. */
export interface FoundPage<T> {
  items: T[];
  next: string | null;
}
export type Found<T> = ({ kind: 'found' } & FoundPage<T>) | { kind: 'failed' };

/** A page with nothing on it, and nothing after it. */
export const NOTHING: { kind: 'found' } & FoundPage<never> = {
  kind: 'found',
  items: [],
  next: null,
};

const PersonSearch = PeopleQuery.shape.q.unwrap();
const PersonCursor = PeopleQuery.shape.cursor.unwrap();

/** The search to send: none for an empty field, null for a text the API would refuse. */
export function searchFor(shape: z.ZodType<string>, text: unknown): { q?: string } | null {
  if (typeof text === 'string' && text.trim() === '') {
    return {};
  }
  const q = shape.safeParse(text);
  return q.success ? { q: q.data } : null;
}

/** Where the page starts: at the top without a cursor, null for one the API would refuse. */
export function startFor(shape: z.ZodType<string>, after: unknown): { cursor?: string } | null {
  if (after === null) {
    return {};
  }
  const cursor = shape.safeParse(after);
  return cursor.success ? { cursor: cursor.data } : null;
}

/** A page of people whose name or email holds the text, or of everyone before anything is typed. */
export async function findPeople(text: unknown, after: unknown): Promise<Found<Person>> {
  const search = searchFor(PersonSearch, text);
  if (search === null) {
    return NOTHING;
  }
  const start = startFor(PersonCursor, after);
  if (start === null) {
    return { kind: 'failed' };
  }
  const query = new URLSearchParams({ ...search, ...start, limit: String(PICK_LIMIT) }).toString();
  const answer = await fetchPeople(query);
  return answer.ok
    ? { kind: 'found', items: answer.data.items, next: answer.data.nextCursor }
    : { kind: 'failed' };
}
