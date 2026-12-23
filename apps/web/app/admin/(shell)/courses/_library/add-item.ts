import 'server-only';
import { LibraryKind } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { addLibraryItem } from '../../../../_api/library';
import { failureOf, type Failure } from '../_actions/outcome';
import { checkItem, errorsOfPaths, type ItemErrors } from './item-form';
import { LIBRARY_PATH } from './library-state';

export type AddItemResult =
  { kind: 'added'; title: string } | { kind: 'invalid'; errors: ItemErrors } | Failure;

const Text = z.string().max(20_000);
// A server action can be called with anything, so what arrives is read like any other input.
const Values = z.strictObject({
  kind: LibraryKind,
  url: Text,
  targetId: Text,
  minutes: Text,
  seconds: Text,
  title: Text,
  description: Text,
});

/** Adds an item to the library from the form. */
export async function addItem(input: unknown): Promise<AddItemResult> {
  const values = Values.safeParse(input);
  if (!values.success) {
    return { kind: 'failed', requestId: null };
  }
  const checked = checkItem(values.data);
  if (!checked.ok) {
    return { kind: 'invalid', errors: checked.errors };
  }
  const answer = await addLibraryItem(checked.body);
  if (answer.ok) {
    revalidatePath(LIBRARY_PATH);
    return { kind: 'added', title: answer.data.title };
  }
  return answer.kind === 'invalid'
    ? { kind: 'invalid', errors: errorsOfPaths(answer.paths, values.data.kind) }
    : failureOf(answer);
}
