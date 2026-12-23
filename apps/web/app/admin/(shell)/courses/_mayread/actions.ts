'use server';

import { changeField, type ChangeResult } from './change';

// A server action, so Next.js checks that a call comes from this site before it runs. The
// argument is typed for the screen only: it is read again as untrusted input.
export async function changeFieldAction(input: {
  itemId: string;
  field: string;
  allow: boolean;
}): Promise<ChangeResult> {
  return changeField(input);
}
