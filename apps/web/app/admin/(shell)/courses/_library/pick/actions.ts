'use server';

import { findItems, type FindResult } from './find-items';

// A server action, so Next.js checks that a call comes from this site before it runs. The
// argument is typed for the screen only: it is read again as untrusted input.
export async function findItemsAction(question: {
  search?: string;
  cursor?: string;
}): Promise<FindResult> {
  return findItems(question);
}
