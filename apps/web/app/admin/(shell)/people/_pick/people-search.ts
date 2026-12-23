'use client';

import type { Person } from '@open-lms/contracts';
import type { RemotePage, RemotePageRequest, SelectOption } from '@open-lms/maker-ui';
import { useRef } from 'react';
import { nameOf } from '../_copy/people';
import { findPeopleAction } from './actions';
import { useCursorPages } from './useCursorPages';

export const nameOfPerson = (person: Person): string =>
  nameOf({ name: person.displayName, email: person.email });

const optionOf = (person: Person): SelectOption => ({
  value: person.id,
  label: nameOfPerson(person),
  description: person.email,
});

/** Asks the server for people to pick from, keeping each so the one picked can be checked. */
export function usePeopleSearch(): {
  loadPage: (request: RemotePageRequest) => Promise<RemotePage>;
  found: (id: string) => Person | undefined;
} {
  const seen = useRef(new Map<string, Person>());
  const loadPage = useCursorPages(async (query, after) => {
    const result = await findPeopleAction(query, after);
    if (result.kind === 'found') {
      result.items.forEach((person) => seen.current.set(person.id, person));
    }
    return result;
  }, optionOf);
  return { loadPage, found: (id) => seen.current.get(id) };
}
