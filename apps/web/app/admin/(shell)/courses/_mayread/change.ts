import 'server-only';
import { ContextField, ContextPolicyParams } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ApiFailure } from '../../../../_api/admin-call';
import { fetchContextPolicy, saveContextPolicy } from '../../../../_api/context-policy';
import { coursePath } from '../_course/model';

export type Refusal =
  | { kind: 'signed_out' }
  /** The person may no longer do this. */
  | { kind: 'forbidden' }
  /** No clear answer came, so the change may or may not have been saved. */
  | { kind: 'unsure' }
  | { kind: 'failed'; requestId: string | null };
/** `allowed` is the whole list as stored now, which others may have changed too. */
export type ChangeResult = { kind: 'saved'; allowed: ContextField[] } | Refusal;

const Input = z.strictObject({
  itemId: ContextPolicyParams.shape.itemId,
  field: ContextField,
  allow: z.boolean(),
});
const FAILED: Refusal = { kind: 'failed', requestId: null };

function refusalOf(failure: ApiFailure): Refusal {
  switch (failure.kind) {
    case 'signed_out':
    case 'account':
      return { kind: 'signed_out' };
    case 'forbidden':
      return { kind: 'forbidden' };
    case 'error':
      return { kind: 'failed', requestId: failure.requestId };
    default:
      return FAILED;
  }
}

const maybeSaved = (failure: ApiFailure): boolean =>
  failure.kind === 'unreadable' || (failure.kind === 'unavailable' && failure.reason === 'network');

/**
 * Allows or stops one field. The API replaces the whole list, so the list is read again first:
 * a page left open cannot bring back what someone else has turned off since.
 */
export async function changeField(input: unknown): Promise<ChangeResult> {
  const given = Input.safeParse(input);
  if (!given.success) {
    return FAILED;
  }
  const { itemId, field, allow } = given.data;
  const current = await fetchContextPolicy(itemId);
  if (!current.ok) {
    return refusalOf(current);
  }
  const others = current.data.allowedFields.filter((name) => name !== field);
  const saved = await saveContextPolicy(itemId, allow ? [...others, field] : others);
  if (!saved.ok) {
    return maybeSaved(saved) ? { kind: 'unsure' } : refusalOf(saved);
  }
  revalidatePath(coursePath(itemId), 'layout');
  return { kind: 'saved', allowed: saved.data.allowedFields };
}
