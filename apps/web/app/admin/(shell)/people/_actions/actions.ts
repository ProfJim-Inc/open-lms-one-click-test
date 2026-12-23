'use server';

import { addPerson, changePerson, type AddResult, type ChangeResult } from './change';

// Server actions, so Next.js checks that a call comes from this site before it runs. The
// arguments are typed for the screens only: each is read again as untrusted input.
export async function changePersonAction(id: string, action: unknown): Promise<ChangeResult> {
  return changePerson(id, action);
}

export async function addPersonAction(input: unknown): Promise<AddResult> {
  return addPerson(input);
}
