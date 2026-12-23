import type { ListedPerson, Person, PersonRole } from '@open-lms/contracts';

export const PERSON_ID = '11111111-1111-4111-8111-111111111101';

/** A role as the API lists it; given by an admin unless other sources are named. */
export const held = (role: string, ...sources: string[]): PersonRole => ({
  role,
  sources: sources.length > 0 ? sources : ['manual'],
});

/** An active person who has signed in and holds no role, changed by what a test passes. */
export function aPerson(changes: Partial<Person> = {}): Person {
  return {
    id: PERSON_ID,
    email: 'farid.haddad@example.org',
    displayName: 'Farid Haddad',
    status: 'active',
    hasSignedIn: true,
    source: 'manual',
    roles: [],
    createdAt: '2026-09-14T09:00:00.000Z',
    updatedAt: '2026-09-14T09:00:00.000Z',
    deactivatedAt: null,
    invite: null,
    ...changes,
  };
}

/** The same person as the people list gives them: in no team, with no courses. */
export const aListedPerson = (changes: Partial<ListedPerson> = {}): ListedPerson => ({
  ...aPerson(changes),
  teams: { items: [], total: 0 },
  learning: { given: 0, done: 0, lastActiveAt: null },
  ...changes,
});

/** What a list row holds for a person in no team, with no courses, who never learned. */
export const NO_FACTS = {
  teams: { names: [], more: 0 },
  learning: { given: 0, done: 0, lastActive: null },
};
