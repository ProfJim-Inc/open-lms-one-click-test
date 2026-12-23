'use server';

import type { Person } from '@open-lms/contracts';
import { findPeople, type Found } from './find';

// A server action, so Next.js checks that the call comes from this site before it runs. Both
// arguments are read again as untrusted input by the function they are handed to.
export async function findPeopleAction(text: unknown, after: unknown): Promise<Found<Person>> {
  return findPeople(text, after);
}
